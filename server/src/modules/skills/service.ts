import type { Container } from '../../platform/container.js';
import type { Skill, SkillImportPreview, SkillSource, SkillType, SkillVersion } from '@devdigest/shared';
import { SkillsRepository } from './repository.js';
import { bodyChanged, fileNameFromUrl, toSkillDto, toVersionList } from './helpers.js';
import { MAX_IMPORT_BYTES } from './constants.js';
import { buildImportPreview } from './import.js';

export interface CreateSkillInput {
  name: string;
  description: string;
  type: SkillType;
  body: string;
  source?: SkillSource;
  enabled?: boolean;
  evidence_files?: string[];
}

export interface UpdateSkillInput {
  name?: string;
  description?: string;
  type?: SkillType;
  body?: string;
  enabled?: boolean;
}

/**
 * Skills service — CRUD over the DB (the source of truth) + the import preview.
 * Imported skills are untrusted: they are always created DISABLED, so a human
 * has to enable them after reading the preview.
 */
export class SkillsService {
  private repo: SkillsRepository;

  constructor(private container: Container) {
    this.repo = new SkillsRepository(container.db);
  }

  async list(workspaceId: string): Promise<Skill[]> {
    const [rows, counts, usage] = await Promise.all([
      this.repo.list(workspaceId),
      this.repo.agentCounts(workspaceId),
      this.repo.usage(workspaceId),
    ]);
    return rows.map((r) => toSkillDto(r, counts.get(r.id) ?? 0, usage.get(r.id)));
  }

  async get(workspaceId: string, id: string): Promise<Skill | undefined> {
    const row = await this.repo.getById(workspaceId, id);
    if (!row) return undefined;
    const counts = await this.repo.agentCounts(workspaceId);
    return toSkillDto(row, counts.get(row.id) ?? 0);
  }

  async create(workspaceId: string, input: CreateSkillInput): Promise<Skill> {
    const source = input.source ?? 'manual';
    // Uploaded/fetched skills have an untrusted origin. Extracted skills come
    // from the user's own repo and keep the user's choice of `enabled`.
    const untrusted = source === 'imported' || source === 'imported_url' || source === 'community';
    const row = await this.repo.insert({
      workspaceId,
      name: input.name.trim(),
      description: input.description.trim(),
      type: input.type,
      source,
      body: input.body.trim(),
      // Untrusted origin → disabled until a human vets and enables it.
      enabled: untrusted ? false : (input.enabled ?? true),
      evidenceFiles: input.evidence_files ?? null,
    });
    return toSkillDto(row, 0);
  }

  async update(workspaceId: string, id: string, patch: UpdateSkillInput): Promise<Skill | undefined> {
    const existing = await this.repo.getById(workspaceId, id);
    if (!existing) return undefined;
    const body = patch.body?.trim();
    const row = await this.repo.update(
      workspaceId,
      id,
      { ...patch, ...(body !== undefined ? { body } : {}) },
      bodyChanged(existing, body),
    );
    return row ? this.get(workspaceId, row.id) : undefined;
  }

  async delete(workspaceId: string, id: string): Promise<boolean> {
    return this.repo.delete(workspaceId, id);
  }

  /** Every saved body of the skill, newest first; undefined = no such skill. */
  async listVersions(workspaceId: string, id: string): Promise<SkillVersion[] | undefined> {
    const row = await this.repo.getById(workspaceId, id);
    if (!row) return undefined;
    return toVersionList(row, await this.repo.listVersions(workspaceId, id));
  }

  /**
   * Restore an old body. History stays immutable: the old text is saved as a
   * NEW version (v{n+1}), so runs scored against any version stay
   * reproducible. Restoring the text the skill already has is a no-op.
   */
  async restoreVersion(
    workspaceId: string,
    id: string,
    version: number,
  ): Promise<Skill | undefined | 'no-version'> {
    const versions = await this.listVersions(workspaceId, id);
    if (!versions) return undefined;
    const target = versions.find((v) => v.version === version);
    if (!target) return 'no-version';
    return this.update(workspaceId, id, { body: target.body });
  }

  /** Parse an uploaded `.md` / `.zip` into a preview. Nothing is stored. */
  previewImport(filename: string, contentBase64: string): SkillImportPreview {
    const bytes = Buffer.from(contentBase64, 'base64');
    return buildImportPreview(filename, bytes, (s) => this.container.tokenizer.count(s));
  }

  /**
   * Fetch a skill file from an https URL (SSRF-guarded adapter) and return the
   * same untrusted preview as a file upload. Nothing is saved.
   */
  async previewImportFromUrl(url: string): Promise<SkillImportPreview> {
    const fetched = await this.container.urlFetcher.fetch(url, { maxBytes: MAX_IMPORT_BYTES });
    return buildImportPreview(fileNameFromUrl(fetched.url), fetched.bytes, (s) =>
      this.container.tokenizer.count(s),
    );
  }
}
