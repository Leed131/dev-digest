import type { CiInstallation, CiRun, CiRunStatus, Verdict } from '@devdigest/shared';

/**
 * Pure helpers for the ci module (no I/O). Row → DTO mapping takes plain
 * shapes so `$inferSelect` types never leave the repository.
 */

/** Kebab-case `[a-z0-9-]` slug; never empty and never contains path characters (`../x` → `x`). */
export function slugify(input: string): string {
  const slug = input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'item';
}

/** AC-39: status from counts + gate. Failure-by-rejection is handled by the caller. */
export function deriveRunStatus(findingsCount: number, gateTripped: boolean): CiRunStatus {
  if (gateTripped) return 'failed';
  return findingsCount > 0 ? 'succeeded' : 'no_findings';
}

/** Only absolute `https://github.com/` URLs are rendered or stored as links (AC-48). */
export function isGithubUrl(url: string | null | undefined): url is string {
  return typeof url === 'string' && url.startsWith('https://github.com/');
}

export interface InstallationView {
  id: string;
  agentId: string;
  repo: string;
  targetType: CiInstallation['target_type'];
  installedAt: Date;
  postAs: CiInstallation['post_as'];
  triggers: string[];
  installMethod: CiInstallation['install_method'];
  prUrl: string | null;
  workflowVersion: number;
}

export function toInstallationDto(
  row: InstallationView,
  extra: {
    lastRunStatus: CiRunStatus | null;
    lastActivityAt: Date | null;
    configChanged: boolean;
  },
): CiInstallation {
  return {
    id: row.id,
    agent_id: row.agentId,
    repo: row.repo,
    target_type: row.targetType,
    installed_at: row.installedAt.toISOString(),
    post_as: row.postAs,
    triggers: row.triggers,
    install_method: row.installMethod,
    pr_url: isGithubUrl(row.prUrl) ? row.prUrl : null,
    workflow_version: row.workflowVersion,
    last_run_status: extra.lastRunStatus,
    last_activity_at: extra.lastActivityAt?.toISOString() ?? null,
    config_changed_since_export: extra.configChanged,
  };
}

export interface CiRunView {
  id: string;
  ciInstallationId: string | null;
  prNumber: number | null;
  ranAt: Date | null;
  status: string | null;
  findingsCount: number | null;
  costUsd: number | null;
  githubUrl: string | null;
  source: string | null;
  repo: string | null;
  prTitle: string | null;
  commitSha: string | null;
  verdict: string | null;
  critical: number | null;
  warning: number | null;
  suggestion: number | null;
  blockers: number | null;
  durationMs: number | null;
  failureReason: string | null;
  githubRunId: number | null;
  agentId: string | null;
  agentName: string | null;
}

const VERDICTS: readonly Verdict[] = ['request_changes', 'approve', 'comment'];

export function toCiRunDto(row: CiRunView): CiRun {
  return {
    id: row.id,
    ci_installation_id: row.ciInstallationId,
    pr_number: row.prNumber,
    ran_at: row.ranAt?.toISOString() ?? null,
    status: row.status,
    findings_count: row.findingsCount,
    cost_usd: row.costUsd,
    github_url: isGithubUrl(row.githubUrl) ? row.githubUrl : null,
    source: row.source,
    agent: row.agentName,
    duration_s: row.durationMs != null ? row.durationMs / 1000 : null,
    repo: row.repo ?? '',
    agent_id: row.agentId,
    pr_title: row.prTitle,
    verdict: VERDICTS.includes(row.verdict as Verdict) ? (row.verdict as Verdict) : null,
    critical: row.critical,
    warning: row.warning,
    suggestion: row.suggestion,
    blockers: row.blockers,
    commit_sha: row.commitSha,
    github_run_id: row.githubRunId ?? 0,
    failure_reason: row.failureReason,
  };
}

/** "owner/name" → RepoRef. */
export function toRepoRef(fullName: string): { owner: string; name: string } {
  const [owner = '', name = ''] = fullName.split('/', 2);
  return { owner, name };
}
