import type { SmartDiff } from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { NotFoundError } from '../../platform/errors.js';
import { buildSmartDiff } from './helpers.js';
import { SmartDiffRepository } from './repository.js';

/** Smart Diff use case: group a PR's files by role; no GitHub or LLM call. */
export class SmartDiffService {
  private repo: SmartDiffRepository;
  constructor(container: Container) {
    this.repo = new SmartDiffRepository(container.db);
  }

  async get(workspaceId: string, prId: string): Promise<SmartDiff> {
    const pull = await this.repo.getPull(workspaceId, prId);
    if (!pull) throw new NotFoundError('Pull request not found');
    const [files, reviews] = await Promise.all([
      this.repo.files(workspaceId, prId),
      this.repo.reviewsWithFindings(workspaceId, prId),
    ]);
    return buildSmartDiff(files, reviews);
  }
}
