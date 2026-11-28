import { inflateRawSync } from 'node:zlib';
import { SkillType, type SkillImportPreview } from '@devdigest/shared';
import { ValidationError } from '../../platform/errors.js';
import {
  EXECUTABLE_EXTENSIONS,
  INJECTION_PATTERNS,
  KEPT_FRONTMATTER_KEYS,
  MAX_IMPORT_BYTES,
  MAX_SKILL_BODY_CHARS,
  MAX_SKILL_MD_BYTES,
} from './constants.js';

/**
 * Skill import — PURE helpers (no DB, no network, no filesystem).
 *
 * An imported skill is UNTRUSTED input: somebody else's instructions that will
 * be pasted into our agent's prompt. So the import:
 *  - reads only the markdown core (SKILL.md, or the single .md) — every other
 *    archive entry is listed as ignored and never decompressed, stored or run;
 *  - keeps only name/description/type from the frontmatter (drops allowed-tools,
 *    hooks, … — those are capabilities for other harnesses, not rules);
 *  - strips hidden content (HTML comments, zero-width characters);
 *  - reports injection-looking phrases as warnings for the human preview.
 * Nothing is saved here: the caller returns a preview; saving is a separate,
 * explicit request after the user confirms.
 */

export interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  size: number;
  localOffset: number;
}

const SIG_EOCD = 0x06054b50;
const SIG_CEN = 0x02014b50;
const SIG_LOC = 0x04034b50;

export function isZip(buf: Buffer): boolean {
  return buf.length >= 4 && buf.readUInt32LE(0) === SIG_LOC;
}

/** List entries of a zip archive from its central directory. */
export function listZipEntries(buf: Buffer): ZipEntry[] {
  // End Of Central Directory: last 22 bytes + optional comment (≤ 65535).
  let eocd = -1;
  if (buf.length < 22) throw new ValidationError('Not a valid zip archive (no central directory)');
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === SIG_EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ValidationError('Not a valid zip archive (no central directory)');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const entries: ZipEntry[] = [];
  for (let i = 0; i < count; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== SIG_CEN) {
      throw new ValidationError('Corrupted zip archive');
    }
    const method = buf.readUInt16LE(p + 10);
    const compressedSize = buf.readUInt32LE(p + 20);
    const size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString('utf8');
    entries.push({ name, method, compressedSize, size, localOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** Read one entry's bytes (stored or deflate), with a hard size cap. */
export function readZipEntry(buf: Buffer, e: ZipEntry): Buffer {
  if (e.size > MAX_SKILL_MD_BYTES) throw new ValidationError(`${e.name} is too large`);
  const p = e.localOffset;
  // Offsets come from the (untrusted) archive: out of range = 400, not a RangeError/500.
  if (p + 30 > buf.length || buf.readUInt32LE(p) !== SIG_LOC) throw new ValidationError('Corrupted zip archive');
  const nameLen = buf.readUInt16LE(p + 26);
  const extraLen = buf.readUInt16LE(p + 28);
  const start = p + 30 + nameLen + extraLen;
  if (start + e.compressedSize > buf.length) throw new ValidationError('Corrupted zip archive');
  const data = buf.subarray(start, start + e.compressedSize);
  if (e.method === 0) return Buffer.from(data);
  if (e.method === 8) {
    try {
      return inflateRawSync(data, { maxOutputLength: MAX_SKILL_MD_BYTES });
    } catch {
      throw new ValidationError(`${e.name} could not be decompressed (corrupted or too large)`);
    }
  }
  throw new ValidationError(`Unsupported zip compression method ${e.method}`);
}

const isDir = (name: string) => name.endsWith('/');
const isJunk = (name: string) => name.startsWith('__MACOSX/') || name.split('/').pop()!.startsWith('._');
const baseName = (name: string) => name.split('/').pop() ?? name;
const depth = (name: string) => name.split('/').length;

export function isExecutable(name: string): boolean {
  const lower = name.toLowerCase();
  return EXECUTABLE_EXTENSIONS.some((ext) => lower.endsWith(ext));
}

/**
 * Pick the markdown core of an archive: the shallowest `SKILL.md`, else the only
 * `.md` file. Everything else is "ignored".
 */
export function pickSkillEntry(entries: ZipEntry[]): { core: ZipEntry; ignored: string[] } {
  const files = entries.filter((e) => !isDir(e.name) && !isJunk(e.name));
  const byDepth = (a: ZipEntry, b: ZipEntry) => depth(a.name) - depth(b.name);
  const skillMd = files.filter((e) => baseName(e.name).toLowerCase() === 'skill.md').sort(byDepth);
  let core = skillMd[0];
  if (!core) {
    const mds = files.filter((e) => e.name.toLowerCase().endsWith('.md'));
    if (mds.length === 1) core = mds[0];
  }
  if (!core) {
    throw new ValidationError('Archive has no SKILL.md (and not exactly one .md file) — nothing to import');
  }
  const ignored = files.filter((e) => e !== core).map((e) => e.name);
  return { core, ignored };
}

export interface Frontmatter {
  data: Record<string, string>;
  body: string;
}

/** Minimal YAML frontmatter reader: `key: value`, quoted values, `>`/`|` blocks. */
export function parseFrontmatter(text: string): Frontmatter {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { data: {}, body: text };
  const data: Record<string, string> = {};
  const lines = m[1]!.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const kv = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(lines[i]!);
    if (!kv) continue;
    const key = kv[1]!;
    let value = kv[2]!.trim();
    if (value === '>' || value === '|' || value === '>-' || value === '|-') {
      const block: string[] = [];
      while (i + 1 < lines.length && /^\s+/.test(lines[i + 1]!)) block.push(lines[++i]!.trim());
      value = block.join(value.startsWith('>') ? ' ' : '\n');
    }
    data[key] = value.replace(/^(['"])([\s\S]*)\1$/, '$2');
  }
  return { data, body: text.slice(m[0].length) };
}

/** Remove hidden content an author could use to smuggle instructions. */
export function sanitizeBody(body: string): { body: string; warnings: string[] } {
  const warnings: string[] = [];
  let out = body;
  const comments = out.match(/<!--[\s\S]*?-->/g);
  if (comments) {
    out = out.replace(/<!--[\s\S]*?-->/g, '').replace(/\n{3,}/g, '\n\n');
    warnings.push(`Removed ${comments.length} hidden HTML comment(s)`);
  }
  const zw = out.match(/[​-‏‪-‮⁠-⁤﻿]/g);
  if (zw) {
    out = out.replace(/[​-‏‪-‮⁠-⁤﻿]/g, '');
    warnings.push(`Removed ${zw.length} invisible character(s)`);
  }
  return { body: out.trim(), warnings };
}

/** Injection-looking phrases (reported, not removed). */
export function injectionWarnings(text: string): string[] {
  return INJECTION_PATTERNS.filter((p) => p.re.test(text)).map((p) => `Suspicious: ${p.label}`);
}

/** kebab-case slug for a skill name. */
export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/\.md$/i, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'imported-skill'
  );
}

/** Guess a type from name/description when the file does not declare one. */
export function guessType(text: string): SkillType {
  const t = text.toLowerCase();
  if (/secur|secret|injection|owasp|vulnerab/.test(t)) return 'security';
  if (/rubric|checklist|quality|score/.test(t)) return 'rubric';
  if (/convention|style|naming|house rule|architecture|pattern/.test(t)) return 'convention';
  return 'custom';
}

/** First non-empty paragraph line that is not a heading (fallback description). */
function firstParagraph(body: string): string {
  for (const line of body.split(/\r?\n/)) {
    const l = line.trim();
    if (l && !l.startsWith('#') && !l.startsWith('```') && !l.startsWith('---')) return l.slice(0, 280);
  }
  return '';
}

/**
 * Build the preview for an uploaded file. `content` is the raw file bytes.
 * `countTokens` is injected (tokenizer port) to keep this module pure.
 */
export function buildImportPreview(
  filename: string,
  content: Buffer,
  countTokens: (s: string) => number,
): SkillImportPreview {
  if (content.length === 0) throw new ValidationError('The file is empty');
  if (content.length > MAX_IMPORT_BYTES) throw new ValidationError('The file is too large (max 2 MB)');

  let markdown: string;
  let sourceFile = filename;
  let ignored: string[] = [];
  const warnings: string[] = [];

  if (isZip(content)) {
    const entries = listZipEntries(content);
    const picked = pickSkillEntry(entries);
    sourceFile = picked.core.name;
    ignored = picked.ignored;
    markdown = readZipEntry(content, picked.core).toString('utf8');
    const exec = ignored.filter(isExecutable);
    if (exec.length > 0) {
      warnings.push(`${exec.length} executable file(s) in the archive were ignored and never run: ${exec.join(', ')}`);
    }
  } else if (/\.(md|markdown|txt)$/i.test(filename)) {
    markdown = content.toString('utf8');
  } else {
    throw new ValidationError('Upload a .md file or a .zip archive with a SKILL.md');
  }

  const fm = parseFrontmatter(markdown);
  const dropped = Object.keys(fm.data).filter(
    (k) => !(KEPT_FRONTMATTER_KEYS as readonly string[]).includes(k),
  );
  if (dropped.length > 0) warnings.push(`Ignored frontmatter keys: ${dropped.join(', ')}`);

  const clean = sanitizeBody(fm.body);
  warnings.push(...clean.warnings);
  if (clean.body.length === 0) throw new ValidationError('The skill body is empty');
  if (clean.body.length > MAX_SKILL_BODY_CHARS) {
    throw new ValidationError(`The skill body is too long (max ${MAX_SKILL_BODY_CHARS} characters)`);
  }
  warnings.push(...injectionWarnings(`${fm.data.description ?? ''}\n${clean.body}`));
  if (ignored.length > 0 && /\b(scripts?|run|execute)\b[^\n]*\.(sh|py|js|ps1)\b/i.test(clean.body)) {
    warnings.push('The body refers to bundled scripts — they were NOT imported');
  }

  const heading = /^#\s+(.+)$/m.exec(clean.body)?.[1];
  const name = slugify(fm.data.name || heading || baseName(sourceFile).replace(/\.zip$/i, ''));
  const description = (fm.data.description || firstParagraph(clean.body)).slice(0, 500);
  const declared = SkillType.safeParse(fm.data.type);
  const type = declared.success ? declared.data : guessType(`${name} ${description}`);

  return {
    name,
    description,
    type,
    body: clean.body,
    source_file: sourceFile,
    ignored_files: ignored,
    warnings,
    tokens: countTokens(clean.body),
  };
}
