import type { Container } from '../../platform/container.js';
import { WorkspaceRepository, type WorkspaceRepoRow } from './repository.js';

/** One cloned-repo line of `GET /workspace` (snake_case fields). */
export interface WorkspaceRepoSummary {
  id: string;
  full_name: string;
  clone_path: string | null;
  last_polled_at: string | null;
  cloned: boolean;
}

/** Response of `GET /workspace` (top-level keys kept camelCase for API compatibility). */
export interface WorkspaceOverview {
  workspaceId: string;
  cloneDir: string;
  repos: WorkspaceRepoSummary[];
}

/** Pure DTO mapping of a repo row for the workspace overview. */
export function toWorkspaceRepoSummary(r: WorkspaceRepoRow): WorkspaceRepoSummary {
  return {
    id: r.id,
    full_name: r.fullName,
    clone_path: r.clonePath,
    last_polled_at: r.lastPolledAt?.toISOString() ?? null,
    cloned: Boolean(r.clonePath),
  };
}

/** F1 — workspace manager: where clones live + a summary of cloned repos. */
export class WorkspaceService {
  private repo: WorkspaceRepository;

  constructor(private container: Container) {
    this.repo = new WorkspaceRepository(container.db);
  }

  async overview(workspaceId: string): Promise<WorkspaceOverview> {
    const repos = await this.repo.listRepos(workspaceId);
    return {
      workspaceId,
      cloneDir: this.container.config.cloneDir,
      repos: repos.map(toWorkspaceRepoSummary),
    };
  }
}
