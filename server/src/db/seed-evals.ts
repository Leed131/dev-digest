import 'dotenv/config';
/**
 * L06 Eval Pipeline — load the curated gold set onto a reviewer agent.
 * Idempotent: a case whose name already exists on the agent is skipped.
 *
 *   cd server && pnpm db:seed:evals                      # → "Security Reviewer"
 *   cd server && pnpm db:seed:evals -- --agent "My Agent"
 *
 * Needs no model. Run `pnpm db:seed` first so the agent exists.
 */
import { and, eq } from 'drizzle-orm';
import { createDb } from './client.js';
import * as t from './schema.js';
import { CURATED_SECURITY_CASES } from '../modules/evals/fixtures/curated-cases.js';

export async function seedEvalCases(
  db: ReturnType<typeof createDb>['db'],
  agentName = 'Security Reviewer',
): Promise<{ agentId: string; inserted: number; skipped: number }> {
  const [agent] = await db.select().from(t.agents).where(eq(t.agents.name, agentName)).limit(1);
  if (!agent) throw new Error(`Agent "${agentName}" not found — run pnpm db:seed first`);
  let inserted = 0;
  let skipped = 0;
  for (const c of CURATED_SECURITY_CASES) {
    const [exists] = await db
      .select({ id: t.evalCases.id })
      .from(t.evalCases)
      .where(and(eq(t.evalCases.ownerId, agent.id), eq(t.evalCases.name, c.name)));
    if (exists) {
      skipped += 1;
      continue;
    }
    await db.insert(t.evalCases).values({
      workspaceId: agent.workspaceId,
      ownerKind: 'agent',
      ownerId: agent.id,
      name: c.name,
      inputDiff: c.input_diff,
      expectedOutput: c.expectations,
      status: c.status,
      notes: 'curated (L06 gold set)',
    });
    inserted += 1;
  }
  return { agentId: agent.id, inserted, skipped };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error('DATABASE_URL is required');
    process.exit(1);
  }
  const i = process.argv.indexOf('--agent');
  const agentName = i > 0 ? process.argv[i + 1] : undefined;
  const handle = createDb(url);
  seedEvalCases(handle.db, agentName)
    .then(async (r) => {
      console.log('✓ eval cases seeded', r);
      await handle.close();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('✗ eval seed failed:', (err as Error).message);
      await handle.close();
      process.exit(1);
    });
}
