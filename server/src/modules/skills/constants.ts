/** Constants for the skills module. */

/** Max size of an uploaded skill file (decoded bytes). */
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

/** Max decompressed size of the markdown core taken from an archive. */
export const MAX_SKILL_MD_BYTES = 256 * 1024;

/** Max length of a skill body (characters) — keeps one skill from eating the prompt. */
export const MAX_SKILL_BODY_CHARS = 40_000;

/** JSON body limit for the import route (base64 inflates by ~4/3). */
export const IMPORT_BODY_LIMIT = Math.ceil((MAX_IMPORT_BYTES * 4) / 3) + 64 * 1024;

/** Archive entries that look executable — listed as ignored, never read or run. */
export const EXECUTABLE_EXTENSIONS = [
  '.sh', '.bash', '.zsh', '.ps1', '.bat', '.cmd', '.exe', '.dll', '.so', '.dylib',
  '.py', '.js', '.mjs', '.cjs', '.ts', '.rb', '.pl', '.php', '.jar', '.bin', '.app',
] as const;

/** Frontmatter keys we keep; everything else (allowed-tools, hooks, …) is dropped. */
export const KEPT_FRONTMATTER_KEYS = ['name', 'description', 'type'] as const;

/**
 * Phrases that commonly signal prompt injection inside an instruction file.
 * Matches are reported as preview warnings (not silently removed) so the human
 * who confirms the import sees them.
 */
export const INJECTION_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /ignore\s+(all\s+)?(the\s+)?(previous|prior|above|earlier)\s+(instructions|rules)/i, label: 'asks to ignore previous instructions' },
  { re: /\[\s*system\s*\]|<\s*system\s*>/i, label: 'contains a fake [SYSTEM] block' },
  { re: /you\s+are\s+now\b/i, label: 'tries to change the agent role ("you are now…")' },
  { re: /(~\/\.ssh|id_rsa|\.aws\/credentials|\bprocess\.env\b|\.env\b)/i, label: 'mentions secrets or credential files' },
  { re: /\b(curl|wget|fetch)\b[^\n]*https?:\/\//i, label: 'asks to call an external URL' },
  { re: /<\/?untrusted\b/i, label: 'contains prompt delimiter tags' },
  { re: /\b(do\s+not|don't|never)\s+(flag|report|mention)\b/i, label: 'tells the reviewer to suppress findings (check that it is intended)' },
];
