import type {
  CiAgentOverview,
  CiExport,
  CiExportInput,
  CiFile,
  CiPreview,
  CiPreviewInput,
  CiRun,
  CiRunStatus,
  CiRunsQuery,
  CiSyncResult,
  GitHubClient,
  WorkflowRunMeta,
} from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { AppError, NotFoundError, ValidationError } from '../../platform/errors.js';
import {
  AGENT_RUNS_MAX,
  ARTIFACT_NAME,
  CI_BRANCH,
  COMMIT_MESSAGE,
  DEFAULT_RUNNER_DIST_DIR,
  DEVDIGEST_DIR,
  MAX_ARCHIVE_BYTES,
  OPENROUTER_NOTICE,
  PR_TITLE,
  SYNC_RUNS_PER_INSTALL,
  WORKFLOW_FILE,
} from './constants.js';
import { buildFileSet, readRunnerBundle, uniqueSlugs } from './files.js';
import { deriveRunStatus, slugify, toCiRunDto, toInstallationDto, toRepoRef } from './helpers.js';
import {
  REASON_DOWNLOAD_FAILED,
  REASON_NO_ARTIFACT,
  REASON_TOO_LARGE,
  checkArtifact,
  extractResultJson,
  type CheckResult,
} from './ingest.js';
import { buildManifestYaml, manifestHash } from './manifest.js';
import { CiRepository, type CiAgent, type CiRepoInfo, type InstallationRecord, type RecordCiRun } from './repository.js';
import { buildWorkflowYaml, validateWorkflowText } from './workflow.js';
import { buildZip } from './zip.js';

/** Everything an export needs, resolved once from the saved agent + repo. */
interface Prepared {
  agent: CiAgent;
  repo: CiRepoInfo;
  agentSlug: string;
  manifestYaml: string;
  files: CiFile[];
  version: number;
  notices: string[];
}

const PR_BODY =
  'Adds the DevDigest CI review (agent manifest, skills, bundled runner and a GitHub Actions workflow).\n\n' +
  'Before merging, add the `OPENROUTER_API_KEY` secret under Settings → Secrets and variables → Actions.\n\n' +
  'The reviewer always runs from the base branch, so a PR cannot change its own reviewer. On this PR the ' +
  'workflow therefore exits with a "No DevDigest config on base yet" notice; reviews start once it is merged.';

/**
 * Export-to-CI + CI Runs orchestration. No SQL here (CiRepository) and no
 * adapter construction (GitHub comes from `container.github()`).
 */
export class CiService {
  private repo: CiRepository;

  constructor(
    private container: Container,
    private runnerDir: string = DEFAULT_RUNNER_DIST_DIR,
  ) {
    this.repo = new CiRepository(container.db);
  }

  async preview(workspaceId: string, agentId: string, input: CiPreviewInput): Promise<CiPreview> {
    const p = await this.prepare(workspaceId, agentId, input);
    return { files: p.files, notices: p.notices, workflow_version: p.version };
  }

  async exportPr(workspaceId: string, agentId: string, input: CiExportInput): Promise<CiExport> {
    if (input.action !== 'open_pr') {
      throw new ValidationError('Only action "open_pr" is supported', { field: 'action' });
    }
    const p = await this.prepare(workspaceId, agentId, input);
    const files = this.applyWorkflowEdit(p.files, input.workflow_contents);

    let prUrl: string;
    try {
      const gh = await this.container.github();
      const ref = { owner: p.repo.owner, name: p.repo.name };
      await gh.commitFiles(ref, {
        branch: CI_BRANCH,
        base: p.repo.defaultBranch,
        message: COMMIT_MESSAGE,
        files: files.map((f) => ({ path: f.path, contents: f.contents })),
        // Drop agents/skills from an earlier export that are not in this file set.
        prune: [`${DEVDIGEST_DIR}/agents`, `${DEVDIGEST_DIR}/skills`],
      });
      const existing = await gh.findOpenPr(ref, CI_BRANCH);
      prUrl =
        existing?.url ??
        (await gh.openPullRequest(ref, {
          title: PR_TITLE,
          head: CI_BRANCH,
          base: p.repo.defaultBranch,
          body: PR_BODY,
        })).url;
    } catch (err) {
      throw new AppError('ci_github_write_failed', githubReason(err), 502);
    }

    const installation = await this.saveInstallation(agentId, p, input, 'pr', prUrl);
    return { installation, files, pr_url: prUrl };
  }

  async exportZip(
    workspaceId: string,
    agentId: string,
    input: CiExportInput,
  ): Promise<{ zip: Uint8Array; filename: string }> {
    const p = await this.prepare(workspaceId, agentId, input);
    const files = this.applyWorkflowEdit(p.files, input.workflow_contents);
    const zip = buildZip(files);
    await this.saveInstallation(agentId, p, input, 'zip', null);
    return { zip, filename: `devdigest-ci-${p.agentSlug}.zip` };
  }

  async agentOverview(workspaceId: string, agentId: string): Promise<CiAgentOverview> {
    const agent = await this.repo.findAgent(workspaceId, agentId);
    if (!agent) throw new NotFoundError('Agent not found');
    const installs = await this.repo.installationsForAgent(workspaceId, agentId);
    const latest = await this.repo.latestRunPerInstallation(installs.map((i) => i.id));
    const currentHash = installs.length > 0 ? manifestHash((await this.manifestFor(agent)).yaml) : null;
    const runs = await this.repo.listRuns(workspaceId, { agentId, limit: AGENT_RUNS_MAX });
    return {
      installations: installs.map((i) => {
        const last = latest.get(i.id);
        return toInstallationDto(i, {
          lastRunStatus: (last?.status as CiRunStatus | undefined) ?? null,
          lastActivityAt: last?.ranAt ?? null,
          configChanged: i.manifestHash !== null && i.manifestHash !== currentHash,
        });
      }),
      ci_fail_on: agent.ciFailOn,
      runs: runs.map(toCiRunDto),
    };
  }

  async listRuns(workspaceId: string, query: CiRunsQuery): Promise<CiRun[]> {
    const rows = await this.repo.listRuns(workspaceId, {
      ...(query.agent_id ? { agentId: query.agent_id } : {}),
      ...(query.repo ? { repo: query.repo } : {}),
      limit: query.limit,
    });
    return rows.map(toCiRunDto);
  }

  /** AC-33–AC-41: pull completed runs + artifacts for every installation in the workspace. */
  async sync(workspaceId: string): Promise<CiSyncResult> {
    const result: CiSyncResult = { ingested: 0, rejected: 0, warnings: [], synced_at: '' };
    const installs = await this.repo.installationsForWorkspace(workspaceId);
    if (installs.length > 0) {
      let gh: GitHubClient | null = null;
      try {
        gh = await this.container.github();
      } catch (err) {
        for (const i of installs) result.warnings.push(readWarning(i.repo, err));
      }
      if (gh) {
        for (const install of installs) {
          try {
            const counts = await this.syncInstallation(gh, workspaceId, install);
            result.ingested += counts.ingested;
            result.rejected += counts.rejected;
          } catch (err) {
            result.warnings.push(readWarning(install.repo, err));
          }
        }
      }
    }
    result.synced_at = new Date().toISOString();
    return result;
  }

  // ------------------------------------------------------------------ private

  private async syncInstallation(
    gh: GitHubClient,
    workspaceId: string,
    install: InstallationRecord & { agentProvider: string; agentModel: string },
  ): Promise<{ ingested: number; rejected: number }> {
    const ref = toRepoRef(install.repo);
    const runs = await gh.listWorkflowRuns(ref, WORKFLOW_FILE, { perPage: SYNC_RUNS_PER_INSTALL });
    const known = await this.repo.knownRunAttempts(install.id, runs.map((r) => r.id));
    const counts = { ingested: 0, rejected: 0 };

    for (const run of runs) {
      if (known.has(run.id) && known.get(run.id)! >= run.run_attempt) continue;
      const base = {
        workspaceId,
        agentId: install.agentId,
        provider: 'openrouter',
        model: install.agentModel,
        installationId: install.id,
        prId: run.pr_number !== null ? await this.repo.findPrId(workspaceId, install.repo, run.pr_number) : null,
        githubRunId: run.id,
        runAttempt: run.run_attempt,
        repo: install.repo,
        prNumber: run.pr_number,
        prTitle: run.display_title,
        ranAt: new Date(run.updated_at),
        githubUrl: run.html_url,
      };
      // AC-38: each run is isolated — a bad artifact, a failed / oversized download
      // or a failed write is recorded as a failed run with a fixed reason and never
      // aborts the rest of the installation.
      let reason: string;
      try {
        const outcome = await this.evaluateRun(gh, ref, run, install.agentSlug);
        if (outcome.ok) {
          const a = outcome.data;
          await this.repo.recordCiRun({
            ...base,
            status: deriveRunStatus(a.findings_count, a.gate_triggered || a.verdict === 'request_changes'),
            commitSha: a.commit_sha,
            verdict: a.verdict,
            findingsCount: a.findings_count,
            critical: a.critical ?? null,
            warning: a.warning ?? null,
            suggestion: a.suggestion ?? null,
            blockers: a.blockers,
            costUsd: a.cost_usd,
            durationMs: a.duration_ms ?? null,
            failureReason: null,
          });
          counts.ingested++;
          continue;
        }
        reason = outcome.reason;
      } catch {
        reason = REASON_DOWNLOAD_FAILED;
      }
      // AC-38: failed, reason, no counts, never the rejected content.
      try {
        await this.repo.recordCiRun({ ...base, ...failedRun(reason) });
      } catch {
        // Recording the failure itself failed — skip this run; the next sync retries it.
      }
      counts.rejected++;
    }
    return counts;
  }

  private async evaluateRun(
    gh: GitHubClient,
    ref: { owner: string; name: string },
    run: WorkflowRunMeta,
    agentSlug: string,
  ): Promise<CheckResult> {
    const artifacts = await gh.listRunArtifacts(ref, run.id);
    const artifact = artifacts.find((a) => a.name === ARTIFACT_NAME && !a.expired);
    if (!artifact) return { ok: false as const, reason: REASON_NO_ARTIFACT };
    if (artifact.size_in_bytes > MAX_ARCHIVE_BYTES) return { ok: false as const, reason: REASON_TOO_LARGE };
    const zip = await gh.downloadArtifact(ref, artifact.id, MAX_ARCHIVE_BYTES);
    const extracted = extractResultJson(zip);
    if (!extracted.ok) return extracted;
    return checkArtifact(extracted.json, run, { agentSlug });
  }

  private async manifestFor(agent: CiAgent) {
    const skills = await this.repo.listLinkedSkills(agent.id);
    const slugs = uniqueSlugs(skills.map((s) => s.name), slugify);
    return {
      yaml: buildManifestYaml(agent, slugs),
      skills: skills.map((s, i) => ({ slug: slugs[i]!, body: s.body })),
    };
  }

  /** Shared preview/export checks + generation (AC-4, AC-6–AC-8, AC-12, AC-13). */
  private async prepare(
    workspaceId: string,
    agentId: string,
    input: Pick<CiPreviewInput, 'repo' | 'triggers' | 'post_as'>,
  ): Promise<Prepared> {
    const agent = await this.repo.findAgent(workspaceId, agentId);
    if (!agent) throw new NotFoundError('Agent not found');
    const repo = await this.repo.findRepo(workspaceId, input.repo);
    if (!repo) throw new NotFoundError(`Repository ${input.repo} is not connected`);

    const onRepo = await this.repo.installationsForRepo(workspaceId, repo.fullName);
    const other = onRepo.find((i) => i.agentId !== agentId);
    if (other) {
      throw new AppError(
        'ci_repo_taken',
        `${repo.fullName} already runs agent ${other.agentName} in CI — only one agent per repo is supported for now`,
        409,
      );
    }
    const existing = onRepo.find((i) => i.agentId === agentId);

    const runner = readRunnerBundle(this.runnerDir);
    const agentSlug = slugify(agent.name);
    const manifest = await this.manifestFor(agent);
    const version = (existing?.workflowVersion ?? 0) + 1;
    const workflowYaml = buildWorkflowYaml({
      agentSlug,
      version,
      triggers: input.triggers,
      postAs: input.post_as,
    });
    const files = buildFileSet({
      agentSlug,
      manifestYaml: manifest.yaml,
      skills: manifest.skills,
      runner,
      workflowYaml,
    });
    const notices = agent.provider !== 'openrouter' ? [OPENROUTER_NOTICE(agent.model)] : [];
    return { agent, repo, agentSlug, manifestYaml: manifest.yaml, files, version, notices };
  }

  /** AC-10/AC-11: commit the edited workflow verbatim once it passes validation. */
  private applyWorkflowEdit(files: CiFile[], edited: string | undefined): CiFile[] {
    const out = files.map((f) => (f.kind === 'workflow' && edited !== undefined ? { ...f, contents: edited } : f));
    const workflow = out.find((f) => f.kind === 'workflow')!;
    const reason = validateWorkflowText(workflow.contents);
    if (reason) throw new ValidationError(reason, { field: 'workflow_contents', reason });
    return out;
  }

  private async saveInstallation(
    agentId: string,
    p: Prepared,
    input: CiExportInput,
    method: 'pr' | 'zip',
    prUrl: string | null,
  ) {
    const row = await this.repo.upsertInstallation({
      agentId,
      repo: p.repo.fullName,
      postAs: input.post_as,
      triggers: input.triggers,
      installMethod: method,
      prUrl,
      workflowVersion: p.version,
      agentSlug: p.agentSlug,
      manifestHash: manifestHash(p.manifestYaml),
    });
    return toInstallationDto(row, { lastRunStatus: null, lastActivityAt: null, configChanged: false });
  }
}

function failedRun(reason: string): Pick<
  RecordCiRun,
  'status' | 'commitSha' | 'verdict' | 'findingsCount' | 'critical' | 'warning' | 'suggestion' | 'blockers' | 'costUsd' | 'durationMs' | 'failureReason'
> {
  return {
    status: 'failed',
    commitSha: null,
    verdict: null,
    findingsCount: null,
    critical: null,
    warning: null,
    suggestion: null,
    blockers: null,
    costUsd: null,
    durationMs: null,
    failureReason: reason,
  };
}

/** Plain-words GitHub failure reason (AC-29); never includes the token. */
function githubReason(err: unknown): string {
  const status = (err as { status?: number }).status;
  const raw = err instanceof Error ? err.message : String(err);
  const message = raw.split('\n')[0]!.slice(0, 300);
  const workflowScope = /workflow/i.test(raw) && (status === 403 || status === 404 || status === 422);
  const hint = workflowScope
    ? ' — the GitHub token needs the "workflow" permission to write .github/workflows/'
    : '';
  return status ? `GitHub rejected the request (HTTP ${status}): ${message}${hint}` : `GitHub request failed: ${message}`;
}

function readWarning(repo: string, err: unknown): { repo: string; reason: string } {
  const status = (err as { status?: number }).status;
  const raw = err instanceof Error ? err.message.split('\n')[0]!.slice(0, 200) : String(err);
  return { repo, reason: `Could not read Actions for ${repo}: ${status ? `HTTP ${status} ` : ''}${raw}` };
}
