import type { CommitPull, GitHubClient, PrHistory, RepoRef } from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { NotFoundError } from '../../platform/errors.js';
import { COMMITS_PER_FILE, GITHUB_CONCURRENCY, MAX_COMMITS, MAX_FILES } from './constants.js';
import { buildHistory, mapLimit } from './helpers.js';
import { HistoryRepository } from './repository.js';

export interface WarnLogger {
  warn: (obj: unknown, msg?: string) => void;
}

const EMPTY: PrHistory = { history: [] };

/**
 * Prior-PRs use case (no LLM): recent commits on the PR's changed files →
 * merged PRs that introduced them. Reads GitHub through the `GitHubClient`
 * port. An unknown PR is a 404; everything else (no token, offline, API
 * error) yields an empty history so the Overview card never fails.
 */
export class HistoryService {
  private repo: HistoryRepository;
  constructor(private container: Container) {
    this.repo = new HistoryRepository(container.db);
  }

  async get(workspaceId: string, prId: string, log: WarnLogger): Promise<PrHistory> {
    const pull = await this.repo.getPull(workspaceId, prId);
    if (!pull) throw new NotFoundError('Pull request not found');
    const repoRow = await this.repo.getRepo(workspaceId, pull.repoId);
    if (!repoRow) throw new NotFoundError('Pull request not found');
    const ref: RepoRef = { owner: repoRow.owner, name: repoRow.name };

    try {
      const gh = await this.container.github();
      const paths = (await this.repo.getFilePaths(workspaceId, pull.id)).slice(0, MAX_FILES);
      if (paths.length === 0) return EMPTY;
      return await this.load(gh, ref, pull.number, paths);
    } catch (err) {
      log.warn({ prId, err: err instanceof Error ? err.message : String(err) }, 'PR history unavailable; serving none');
      return EMPTY;
    }
  }

  private async load(gh: GitHubClient, ref: RepoRef, currentNumber: number, paths: string[]): Promise<PrHistory> {
    // A few calls at a time (GitHub secondary rate limits); one failed call
    // only drops that file/commit, not the whole history.
    const shasPerPath = await mapLimit(paths, GITHUB_CONCURRENCY, (p) =>
      gh.listCommitShasForPath(ref, p, COMMITS_PER_FILE),
    );
    const filesByCommit = new Map<string, string[]>();
    paths.forEach((path, i) => {
      for (const sha of shasPerPath[i] ?? []) {
        const files = filesByCommit.get(sha) ?? [];
        files.push(path);
        filesByCommit.set(sha, files);
      }
    });

    const shas = [...filesByCommit.keys()].slice(0, MAX_COMMITS);
    const pulls = await mapLimit(shas, GITHUB_CONCURRENCY, (sha) => gh.listPullsForCommit(ref, sha));
    const pullsByCommit = new Map<string, CommitPull[]>(shas.map((sha, i) => [sha, pulls[i] ?? []]));
    return buildHistory({ currentNumber, filesByCommit, pullsByCommit });
  }
}
