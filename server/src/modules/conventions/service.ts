import { z } from 'zod';
import type { ConventionCandidate, ConventionsState, ConventionStatus, RepoRef } from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { ExternalServiceError, NotFoundError, ValidationError } from '../../platform/errors.js';
import { defaultFeatureModel, getFeatureModelOverride } from '../settings/feature-models.js';
import { ConventionsRepository } from './repository.js';
import {
  buildUserPrompt,
  dedupeAgainst,
  groundCandidates,
  toConventionDto,
  type SampleFile,
} from './helpers.js';
import { CONFIG_FILES, MAX_CANDIDATES, SAMPLE_FILES, SCHEMA_NAME, SYSTEM_PROMPT } from './constants.js';

/** The model's answer (validated by the LLM adapter). */
export const ConventionExtraction = z.object({
  conventions: z
    .array(
      z.object({
        rule: z.string(),
        category: z.string(),
        evidence_path: z.string(),
        evidence_snippet: z.string(),
        confidence: z.number(),
      }),
    )
    .max(MAX_CANDIDATES * 2),
});

/**
 * Conventions extractor: files are chosen by code (configs + top-ranked
 * samples), the model is called ONCE, and every candidate's evidence is
 * checked against the file by code before anything is stored.
 */
export class ConventionsService {
  private repo: ConventionsRepository;

  constructor(private container: Container) {
    this.repo = new ConventionsRepository(container.db);
  }

  async getState(workspaceId: string, repoId: string): Promise<ConventionsState> {
    await this.requireRepo(workspaceId, repoId);
    const rows = await this.repo.listForRepo(workspaceId, repoId);
    const last = rows.reduce<Date | null>((m, r) => (!m || r.createdAt > m ? r.createdAt : m), null);
    return { conventions: rows.map(toConventionDto), last_scan_at: last?.toISOString() ?? null };
  }

  async extract(workspaceId: string, repoId: string): Promise<ConventionsState> {
    const repo = await this.requireRepo(workspaceId, repoId);
    const ref: RepoRef = { owner: repo.owner, name: repo.name };
    const files = await this.collectSamples(repoId, ref);
    if (!files.some((f) => !(CONFIG_FILES as readonly string[]).includes(f.path))) {
      throw new ValidationError(
        'No source files to analyse yet — wait until the repository is cloned and indexed (repo-intel), then run extraction again.',
      );
    }

    const { provider, model } = await this.resolveModel(workspaceId);
    let raw: z.infer<typeof ConventionExtraction>;
    try {
      const llm = await this.container.llm(provider);
      const res = await llm.completeStructured({
        model,
        schema: ConventionExtraction,
        schemaName: SCHEMA_NAME,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildUserPrompt(repo.fullName, files) },
        ],
        temperature: 0,
      });
      raw = res.data;
    } catch (err) {
      throw new ExternalServiceError(`Convention extraction failed (${provider}/${model}): ${(err as Error).message}`);
    }

    const grounded = groundCandidates(raw.conventions, files).slice(0, MAX_CANDIDATES);
    const existing = await this.repo.listForRepo(workspaceId, repoId);
    const accepted = existing.filter((r) => r.status === 'accepted').map((r) => r.rule);
    await this.repo.replaceCandidates(workspaceId, repoId, dedupeAgainst(grounded, accepted));
    return this.getState(workspaceId, repoId);
  }

  async update(
    workspaceId: string,
    id: string,
    patch: { rule?: string; status?: ConventionStatus },
  ): Promise<ConventionCandidate | undefined> {
    const row = await this.repo.update(workspaceId, id, {
      ...patch,
      ...(patch.rule !== undefined ? { rule: patch.rule.trim() } : {}),
    });
    return row ? toConventionDto(row) : undefined;
  }

  private async requireRepo(workspaceId: string, repoId: string) {
    const repo = await this.repo.getRepo(workspaceId, repoId);
    if (!repo) throw new NotFoundError('Repo not found');
    return repo;
  }

  /** Config files that exist + the top-ranked source files. No model involved. */
  private async collectSamples(repoId: string, ref: RepoRef): Promise<SampleFile[]> {
    const ranked = await this.container.repoIntel.getConventionSamples(repoId, SAMPLE_FILES).catch(() => []);
    const out: SampleFile[] = [];
    for (const path of [...CONFIG_FILES, ...ranked]) {
      if (out.some((f) => f.path === path)) continue;
      try {
        const content = await this.container.git.readFile(ref, path);
        if (content.trim()) out.push({ path, content });
      } catch {
        // missing config file / unreadable path → skip
      }
    }
    return out;
  }

  /** Settings override → the first enabled agent's model → registry default. */
  private async resolveModel(workspaceId: string) {
    return (
      (await getFeatureModelOverride(this.container, workspaceId, 'conventions')) ??
      (await this.repo.firstEnabledAgentModel(workspaceId)) ??
      defaultFeatureModel('conventions')
    );
  }
}
