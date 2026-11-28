import type {
  GitHubClient,
  PrCommentInput,
  PrDetail,
  PrMeta,
  PrReviewComment,
} from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { AppError, NotFoundError } from '../../platform/errors.js';
import { PullsRepository, type RepoRow } from './repository.js';
import { totalRunCostByPr } from './cost.js';
import { findingCountsByPr } from './findings.js';
import {
  latestScoreByPr,
  needsDiffStats,
  toPersistedDetailDto,
  toPrListDto,
  toReviewCommentInput,
} from './helpers.js';
import { BACKFILL_LIMIT } from './constants.js';

/** Minimal pino-compatible warn logger (the route passes `app.log`). */
export interface WarnLogger {
  warn: (obj: unknown, msg?: string) => void;
}

const silent: WarnLogger = { warn: () => undefined };

/**
 * F1 — pulls use cases: PR import from GitHub (list sync + per-PR detail),
 * the PR list aggregates (score, cost, findings) and the live-proxied inline
 * review comments. Local-first: GitHub failures degrade to persisted data
 * wherever the old routes did, and are logged, never thrown.
 *
 * Also reached by other modules as `container.pulls` (e.g. polling reuses
 * `syncFromGitHub`, so the two import paths write identical rows).
 */
export class PullsService {
  private repo: PullsRepository;

  constructor(
    private container: Container,
    private log: WarnLogger = silent,
  ) {
    this.repo = new PullsRepository(container.db);
  }

  /** A repo of the workspace, or NotFoundError. */
  async getRepoOrThrow(workspaceId: string, repoId: string): Promise<RepoRow> {
    const repo = await this.repo.getRepo(workspaceId, repoId);
    if (!repo) throw new NotFoundError('Repo not found');
    return repo;
  }

  /**
   * Pull GitHub's PR list for `repo` and upsert it. Throws on any GitHub /
   * DB failure — callers decide whether that is fatal (poll) or degraded (list).
   * Returns the number of PRs synced.
   */
  async syncFromGitHub(
    workspaceId: string,
    repo: Pick<RepoRow, 'id' | 'owner' | 'name'>,
    gh?: GitHubClient,
  ): Promise<number> {
    const client = gh ?? (await this.container.github());
    const pulls = await client.listPullRequests({ owner: repo.owner, name: repo.name });
    return this.repo.upsertFromGitHub(workspaceId, repo.id, pulls);
  }

  /** GET /repos/:id/pulls — sync (best-effort), backfill diff stats, aggregate. */
  async listForRepo(workspaceId: string, repoId: string): Promise<PrMeta[]> {
    const repo = await this.getRepoOrThrow(workspaceId, repoId);

    let gh: GitHubClient | null = null;
    try {
      gh = await this.container.github();
    } catch (err) {
      this.log.warn({ err }, 'GitHub client unavailable (no token / offline); serving persisted PRs');
    }

    // Local-first: sync from GitHub when a token is configured, but never
    // fail the read — already-imported/seeded PRs stay viewable offline.
    if (gh) {
      try {
        await this.syncFromGitHub(workspaceId, repo, gh);
      } catch (err) {
        this.log.warn({ err }, 'GitHub PR sync skipped (no token / offline); serving persisted PRs');
      }
    }

    const rows = await this.repo.listForRepo(workspaceId, repo.id);

    // Diff stats aren't on GitHub's PR-list payload, so freshly-imported PRs
    // land with zeroed size/diff. Backfill them once from the detail endpoint
    // so the list shows real S/M/L + ± counts. Capped per request (each backfill
    // is a detail fetch) — the periodic refetch chips away at any remainder.
    if (gh) {
      for (const r of rows.filter(needsDiffStats).slice(0, BACKFILL_LIMIT)) {
        try {
          const detail = await gh.getPullRequest({ owner: repo.owner, name: repo.name }, r.number);
          const stats = {
            additions: detail.additions,
            deletions: detail.deletions,
            filesCount: detail.files_count,
          };
          await this.repo.updateDiffStats(workspaceId, r.id, stats);
          Object.assign(r, stats);
        } catch (err) {
          this.log.warn({ err, number: r.number }, 'PR diff-stat backfill skipped');
        }
      }
    }

    const prIds = rows.map((r) => r.id);
    // SCORE = latest review only; COST and FINDINGS span every run on the PR.
    const latestReviewByPr = latestScoreByPr(await this.repo.reviewScores(workspaceId, prIds));
    const totalCostByPr =
      prIds.length > 0
        ? totalRunCostByPr(await this.repo.doneRunUsage(workspaceId, prIds), (model, tokensIn, tokensOut) =>
            this.container.priceBook.estimate(model, tokensIn, tokensOut),
          )
        : new Map<string, number | null>();
    const findingsByPr = findingCountsByPr(await this.repo.openFindingSeverities(workspaceId, prIds));

    const now = Date.now();
    return rows.map((r) =>
      toPrListDto(r, {
        review: latestReviewByPr.get(r.id),
        totalCostUsd: totalCostByPr.get(r.id),
        findings: findingsByPr.get(r.id),
        now,
      }),
    );
  }

  /**
   * GET /pulls/:id — refresh detail from GitHub when a token is configured;
   * otherwise (or on any failure, incl. the persist) serve the persisted
   * files/commits/body so PR detail works offline.
   */
  async getDetail(workspaceId: string, prId: string): Promise<PrDetail> {
    const { pr, repo } = await this.resolvePrAndRepo(workspaceId, prId);
    try {
      const gh = await this.container.github();
      const detail = await gh.getPullRequest({ owner: repo.owner, name: repo.name }, pr.number);
      await this.repo.replaceDetail(workspaceId, pr.id, detail);
      return { ...detail, id: pr.id };
    } catch (err) {
      this.log.warn({ err }, 'GitHub PR detail refresh skipped (no token / offline); serving persisted detail');
      const { files, commits } = await this.repo.persistedDetail(pr.id);
      return toPersistedDetailDto(pr, files, commits);
    }
  }

  // ---- Inline review comments (Files changed tab) -------------------------
  // Proxied live to GitHub (no local persistence): GET reflects existing PR
  // comments; POST creates one immediately.

  async listComments(workspaceId: string, prId: string): Promise<PrReviewComment[]> {
    const { pr, repo } = await this.resolvePrAndRepo(workspaceId, prId);
    let gh: GitHubClient;
    try {
      gh = await this.container.github();
    } catch (err) {
      this.log.warn({ err }, 'GitHub client unavailable; serving no PR comments');
      return [];
    }
    try {
      return await gh.listReviewComments({ owner: repo.owner, name: repo.name }, pr.number);
    } catch (err) {
      this.log.warn({ err }, 'GitHub review-comments fetch skipped (offline / error)');
      return [];
    }
  }

  async postComment(workspaceId: string, prId: string, input: PrCommentInput): Promise<PrReviewComment> {
    const { pr, repo } = await this.resolvePrAndRepo(workspaceId, prId);
    let gh: GitHubClient;
    try {
      gh = await this.container.github();
    } catch {
      throw new AppError('github_unavailable', 'Connect a GitHub token to post comments.', 400);
    }
    try {
      return await gh.createReviewComment(
        { owner: repo.owner, name: repo.name },
        pr.number,
        toReviewCommentInput(pr.headSha, input),
      );
    } catch (err) {
      // GitHub rejects comments on lines outside the diff / on closed PRs (422).
      const msg = err instanceof Error ? err.message : 'Failed to post the comment to GitHub.';
      throw new AppError('github_comment_failed', msg, 400, { cause: String(err) });
    }
  }

  private async resolvePrAndRepo(workspaceId: string, prId: string) {
    const pr = await this.repo.getPull(workspaceId, prId);
    if (!pr) throw new NotFoundError('Pull request not found');
    const repo = await this.repo.getRepo(workspaceId, pr.repoId);
    if (!repo) throw new NotFoundError('Repo not found');
    return { pr, repo };
  }
}
