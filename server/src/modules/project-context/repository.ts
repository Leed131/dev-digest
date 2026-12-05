import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '../../db/client.js';
import * as t from '../../db/schema.js';

export type RepoRow = typeof t.repos.$inferSelect;

export interface DocOwner {
  id: string;
  name: string;
  contextDocs: string[];
}

/** An enabled skill link of an agent (prompt rule: link AND skill enabled), in link order. */
export interface AgentSkillDocs {
  agentId: string;
  skillId: string;
  skillName: string;
  contextDocs: string[];
}

/**
 * Project-context data access. Owns reads/writes of `agents.context_docs` and
 * `skills.context_docs`; every query is scoped by `workspace_id`.
 */
export class ProjectContextRepository {
  constructor(private db: Db) {}

  async getRepo(workspaceId: string, id: string): Promise<RepoRow | undefined> {
    const [row] = await this.db
      .select()
      .from(t.repos)
      .where(and(eq(t.repos.workspaceId, workspaceId), eq(t.repos.id, id)));
    return row;
  }

  async getAgent(workspaceId: string, id: string): Promise<DocOwner | undefined> {
    const [row] = await this.db
      .select({ id: t.agents.id, name: t.agents.name, contextDocs: t.agents.contextDocs })
      .from(t.agents)
      .where(and(eq(t.agents.workspaceId, workspaceId), eq(t.agents.id, id)));
    return row;
  }

  async getSkill(workspaceId: string, id: string): Promise<DocOwner | undefined> {
    const [row] = await this.db
      .select({ id: t.skills.id, name: t.skills.name, contextDocs: t.skills.contextDocs })
      .from(t.skills)
      .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.skills.id, id)));
    return row;
  }

  /** Replace the ordered path list; false when the agent is not in the workspace. */
  async setAgentDocs(workspaceId: string, id: string, paths: string[]): Promise<boolean> {
    const rows = await this.db
      .update(t.agents)
      .set({ contextDocs: paths })
      .where(and(eq(t.agents.workspaceId, workspaceId), eq(t.agents.id, id)))
      .returning({ id: t.agents.id });
    return rows.length > 0;
  }

  async setSkillDocs(workspaceId: string, id: string, paths: string[]): Promise<boolean> {
    const rows = await this.db
      .update(t.skills)
      .set({ contextDocs: paths })
      .where(and(eq(t.skills.workspaceId, workspaceId), eq(t.skills.id, id)))
      .returning({ id: t.skills.id });
    return rows.length > 0;
  }

  /** Enabled skill links (+ their documents) of one agent, in link order. */
  async agentSkillDocs(workspaceId: string, agentId: string): Promise<AgentSkillDocs[]> {
    return this.skillDocsQuery(workspaceId, agentId);
  }

  /** Enabled skill links of every agent in the workspace (for `used_by`). */
  async workspaceSkillDocs(workspaceId: string): Promise<AgentSkillDocs[]> {
    return this.skillDocsQuery(workspaceId);
  }

  async listAgents(workspaceId: string): Promise<DocOwner[]> {
    return this.db
      .select({ id: t.agents.id, name: t.agents.name, contextDocs: t.agents.contextDocs })
      .from(t.agents)
      .where(eq(t.agents.workspaceId, workspaceId));
  }

  private async skillDocsQuery(workspaceId: string, agentId?: string): Promise<AgentSkillDocs[]> {
    const where = and(
      eq(t.agents.workspaceId, workspaceId),
      eq(t.skills.workspaceId, workspaceId),
      eq(t.agentSkills.enabled, true),
      eq(t.skills.enabled, true),
      agentId ? eq(t.agentSkills.agentId, agentId) : undefined,
    );
    return this.db
      .select({
        agentId: t.agentSkills.agentId,
        skillId: t.skills.id,
        skillName: t.skills.name,
        contextDocs: t.skills.contextDocs,
      })
      .from(t.agentSkills)
      .innerJoin(t.agents, eq(t.agentSkills.agentId, t.agents.id))
      .innerJoin(t.skills, eq(t.agentSkills.skillId, t.skills.id))
      .where(where)
      .orderBy(asc(t.agentSkills.order));
  }
}
