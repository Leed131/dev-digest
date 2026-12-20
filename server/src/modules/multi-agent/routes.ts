import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  MultiAgentRun,
  MultiAgentRunSummary,
  RepoMultiAgentRunSummary,
  RunEstimatesResponse,
} from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { RECENT_LIMIT } from './constants.js';
import { MultiAgentService } from './service.js';

const RecentQuery = z.object({
  limit: z.coerce.number().int().min(1).max(RECENT_LIMIT).default(RECENT_LIMIT),
});

/**
 * multi-agent module (read-only). A multi-agent run is STARTED via
 * POST /pulls/:id/review {agentIds} (reviews module).
 *   GET /multi-agent-runs/:id         → MultiAgentRun (columns, totals, groups)
 *   GET /pulls/:id/multi-agent-runs   → MultiAgentRunSummary[] (≤10, newest first)
 *   GET /repos/:id/multi-agent-runs   → RepoMultiAgentRunSummary[] (?limit ≤10, newest first, any PR)
 *   GET /run-estimates                → RunEstimatesResponse (per-agent hints)
 */
export default async function multiAgentRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const { container } = app;
  const service = new MultiAgentService(container);

  app.get(
    '/multi-agent-runs/:id',
    { schema: { params: IdParams, response: { 200: MultiAgentRun } } },
    async (req) => {
      const { workspaceId } = await getContext(container, req);
      return service.get(workspaceId, req.params.id);
    },
  );

  app.get(
    '/pulls/:id/multi-agent-runs',
    { schema: { params: IdParams, response: { 200: z.array(MultiAgentRunSummary) } } },
    async (req) => {
      const { workspaceId } = await getContext(container, req);
      return service.listForPull(workspaceId, req.params.id);
    },
  );

  app.get(
    '/repos/:id/multi-agent-runs',
    {
      schema: {
        params: IdParams,
        querystring: RecentQuery,
        response: { 200: z.array(RepoMultiAgentRunSummary) },
      },
    },
    async (req) => {
      const { workspaceId } = await getContext(container, req);
      return service.listForRepo(workspaceId, req.params.id, req.query.limit);
    },
  );

  app.get('/run-estimates', { schema: { response: { 200: RunEstimatesResponse } } }, async (req) => {
    const { workspaceId } = await getContext(container, req);
    return service.estimates(workspaceId);
  });
}
