import type { BlastRadius } from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { NotFoundError } from '../../platform/errors.js';
import { loadDiff } from '../_shared/diff-loader.js';
import type { BlastResult } from '../repo-intel/types.js';
import { MAX_CALLERS_PER_SYMBOL } from './constants.js';
import { failedBlastResult, toBlastRadius } from './helpers.js';
import { BlastRepository } from './repository.js';

/** Pino-compatible logger subset (`req.log` satisfies it). */
export interface InfoLogger {
  info: (obj: unknown, msg?: string) => void;
  warn: (obj: unknown, msg?: string) => void;
}

/**
 * Blast-radius use case: changed files of the PR → repo-intel index → mapped
 * response. No LLM call and no reparse; one facade call per request.
 */
export class BlastService {
  private repo: BlastRepository;
  constructor(private container: Container) {
    this.repo = new BlastRepository(container.db);
  }

  async get(workspaceId: string, prId: string, log: InfoLogger): Promise<BlastRadius> {
    const started = Date.now();
    const pull = await this.repo.getPull(workspaceId, prId);
    if (!pull) throw new NotFoundError('Pull request not found');
    const repoRow = await this.repo.getRepo(workspaceId, pull.repoId);
    if (!repoRow) throw new NotFoundError('Pull request not found');

    // loadDiff prefers `git diff base...head` and falls back to pr_files, so it
    // works before GET /pulls/:id has filled pr_files.
    const diff = await loadDiff(this.container, this.container.reviewRepo, workspaceId, pull, repoRow);
    let changedFiles = diff.files.map((f) => f.path);
    if (changedFiles.length === 0) {
      // The clone is shallow and usually lacks the PR head, and pr_files stays
      // empty until the PR detail was opened once (e.g. a fresh PR asked about
      // over MCP). Refresh the detail from GitHub — it persists pr_files.
      try {
        const detail = await this.container.pulls.getDetail(workspaceId, prId);
        changedFiles = detail.files.map((f) => f.path);
      } catch (err) {
        log.warn({ prId, err: err instanceof Error ? err.message : String(err) }, 'blast radius: PR files unavailable');
      }
    }

    let result: BlastResult;
    try {
      result = await this.container.repoIntel.getBlastRadius(repoRow.id, changedFiles);
    } catch (err) {
      log.warn({ prId, repoId: repoRow.id, err: err instanceof Error ? err.message : String(err) }, 'blast radius lookup failed');
      result = failedBlastResult();
    }

    const blast = toBlastRadius(result, { maxCallersPerSymbol: MAX_CALLERS_PER_SYMBOL });
    log.info(
      {
        prId,
        repoId: repoRow.id,
        changedFiles: changedFiles.length,
        symbols: blast.changed_symbols.length,
        callers: blast.downstream.reduce((n, d) => n + d.callers.length, 0),
        endpoints: blast.impacted_endpoints?.length ?? 0,
        crons: blast.downstream.reduce((n, d) => n + d.crons_affected.length, 0),
        degraded: blast.degraded,
        reason: blast.reason,
        ms: Date.now() - started,
      },
      'blast radius read from index',
    );
    return blast;
  }
}
