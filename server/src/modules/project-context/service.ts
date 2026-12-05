import type {
  AgentContextDocs,
  ContextDoc,
  ContextDocContent,
  ContextDocList,
  SkillContextDocs,
} from '@devdigest/shared';
import type { Container } from '../../platform/container.js';
import { NotFoundError, ValidationError } from '../../platform/errors.js';
import { MAX_ATTACHED_DOCS, MAX_LISTED_DOCS } from './constants.js';
import {
  classifyDoc,
  docFolder,
  docName,
  estimateTokens,
  isSafeDocPath,
  matchesAnyGlob,
} from './helpers.js';
import { ProjectContextRepository, type RepoRow } from './repository.js';

/**
 * Project Context Folder use cases: list attachable documents straight from git
 * (default-branch tip, no LLM call), preview one, and save the ordered path
 * lists of agents and skills. Only paths are stored; text is read at run time.
 */
export class ProjectContextService {
  private repo: ProjectContextRepository;

  constructor(private container: Container) {
    this.repo = new ProjectContextRepository(container.db);
  }

  private async requireRepo(workspaceId: string, repoId: string): Promise<RepoRow> {
    const row = await this.repo.getRepo(workspaceId, repoId);
    if (!row) throw new NotFoundError('Repo not found');
    return row;
  }

  async list(workspaceId: string, repoId: string): Promise<ContextDocList> {
    const repo = await this.requireRepo(workspaceId, repoId);
    const ref = repo.defaultBranch;
    const ref0 = { repo_id: repo.id, ref };
    let entries: Awaited<ReturnType<Container['git']['listFilesAt']>>;
    try {
      const sha = await this.container.git.resolveBranch({ owner: repo.owner, name: repo.name }, ref);
      entries = await this.container.git.listFilesAt({ owner: repo.owner, name: repo.name }, sha);
    } catch (e) {
      return { ...ref0, available: false, reason: reasonOf(e), docs: [] };
    }
    const globs = this.container.config.contextGlobs;
    const usage = await this.usageCounts(workspaceId);
    const docs: ContextDoc[] = entries
      .filter((e) => isSafeDocPath(e.path) && matchesAnyGlob(e.path, globs))
      .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
      .slice(0, MAX_LISTED_DOCS)
      .map((e) => ({
        path: e.path,
        name: docName(e.path),
        folder: docFolder(e.path),
        type: classifyDoc(e.path),
        tokens: estimateTokens(e.size),
        used_by: usage.get(e.path) ?? 0,
      }));
    return { ...ref0, available: true, docs };
  }

  async content(workspaceId: string, repoId: string, path: string): Promise<ContextDocContent> {
    const repo = await this.requireRepo(workspaceId, repoId);
    const ref = { owner: repo.owner, name: repo.name };
    if (!isSafeDocPath(path) || !matchesAnyGlob(path, this.container.config.contextGlobs)) {
      throw new NotFoundError('Document not found');
    }
    try {
      const sha = await this.container.git.resolveBranch(ref, repo.defaultBranch);
      const tree = await this.container.git.listFilesAt(ref, sha);
      if (!tree.some((e) => e.path === path)) throw new NotFoundError('Document not found');
      const content = await this.container.git.readFileAt(ref, sha, path);
      return { path, type: classifyDoc(path), tokens: this.container.tokenizer.count(content), content };
    } catch (e) {
      if (e instanceof NotFoundError) throw e;
      throw new NotFoundError(`Document unavailable: ${reasonOf(e)}`);
    }
  }

  async getAgent(workspaceId: string, agentId: string): Promise<AgentContextDocs> {
    const agent = await this.repo.getAgent(workspaceId, agentId);
    if (!agent) throw new NotFoundError('Agent not found');
    const skills = await this.repo.agentSkillDocs(workspaceId, agentId);
    const own = new Set(agent.contextDocs);
    const seen = new Set<string>();
    const inherited: AgentContextDocs['inherited'] = [];
    for (const s of skills) {
      for (const path of s.contextDocs) {
        if (own.has(path) || seen.has(path)) continue;
        seen.add(path);
        inherited.push({ path, skill_id: s.skillId, skill_name: s.skillName });
      }
    }
    return { paths: agent.contextDocs, inherited };
  }

  async setAgent(workspaceId: string, agentId: string, paths: string[]): Promise<AgentContextDocs> {
    const ok = await this.repo.setAgentDocs(workspaceId, agentId, validatePaths(paths));
    if (!ok) throw new NotFoundError('Agent not found');
    return this.getAgent(workspaceId, agentId);
  }

  async getSkill(workspaceId: string, skillId: string): Promise<SkillContextDocs> {
    const skill = await this.repo.getSkill(workspaceId, skillId);
    if (!skill) throw new NotFoundError('Skill not found');
    return { paths: skill.contextDocs };
  }

  async setSkill(workspaceId: string, skillId: string, paths: string[]): Promise<SkillContextDocs> {
    const clean = validatePaths(paths);
    const ok = await this.repo.setSkillDocs(workspaceId, skillId, clean);
    if (!ok) throw new NotFoundError('Skill not found');
    return { paths: clean };
  }

  /** path → number of agents using it directly or through an enabled skill. */
  private async usageCounts(workspaceId: string): Promise<Map<string, number>> {
    const [agents, links] = await Promise.all([
      this.repo.listAgents(workspaceId),
      this.repo.workspaceSkillDocs(workspaceId),
    ]);
    const perAgent = new Map<string, Set<string>>(agents.map((a) => [a.id, new Set(a.contextDocs)]));
    for (const l of links) {
      const set = perAgent.get(l.agentId);
      if (set) for (const p of l.contextDocs) set.add(p);
    }
    const counts = new Map<string, number>();
    for (const set of perAgent.values()) for (const p of set) counts.set(p, (counts.get(p) ?? 0) + 1);
    return counts;
  }
}

/** De-duplicate (first wins), cap the count and require safe repo-relative `.md` paths. */
function validatePaths(paths: string[]): string[] {
  const unique = [...new Set(paths)];
  if (unique.length > MAX_ATTACHED_DOCS) {
    throw new ValidationError(`At most ${MAX_ATTACHED_DOCS} documents can be attached`);
  }
  const bad = unique.find((p) => !isSafeDocPath(p));
  if (bad !== undefined) throw new ValidationError('Invalid document path', { path: bad });
  return unique;
}

/** Short, content-free reason for the UI and logs. */
function reasonOf(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  return msg.replace(/\s+/g, ' ').slice(0, 200);
}
