import type { Container } from '../../platform/container.js';
import { PollingRepository } from './repository.js';

/** Response of `POST /repos/:id/poll` (kept camelCase for API compatibility). */
export interface PollResult {
  synced: number;
  reviewTriggered: false;
}

/**
 * F1 — polling use case. A MANUAL refresh that only syncs the PR list through
 * the SAME upsert as `GET /repos/:id/pulls` (`container.pulls.syncFromGitHub`),
 * then bumps `last_polled_at`. Unlike the list it is not degraded: a missing
 * token or GitHub error fails the request. It never triggers a review.
 */
export class PollingService {
  private repo: PollingRepository;

  constructor(private container: Container) {
    this.repo = new PollingRepository(container.db);
  }

  async poll(workspaceId: string, repoId: string): Promise<PollResult> {
    const repo = await this.container.pulls.getRepoOrThrow(workspaceId, repoId);
    const synced = await this.container.pulls.syncFromGitHub(workspaceId, repo);
    await this.repo.touchPolled(workspaceId, repo.id);
    // NOTE: no review is triggered here — manual trigger only.
    return { synced, reviewTriggered: false };
  }
}
