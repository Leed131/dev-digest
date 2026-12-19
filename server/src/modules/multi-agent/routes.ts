import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { MultiAgentRun, MultiAgentRunSummary, RunEstimatesResponse } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { MultiAgentService } from './service.js';

/**
 * multi-agent module (read-only). A multi-agent run is STARTED via
 * POST /pulls/:id/review {agentIds} (reviews module).
 *   GET /multi-agent-runs/:id         → MultiAgentRun (columns, totals, groups)
 *   GET /pulls/:id/multi-agent-runs   → MultiAgentRunSummary[] (≤10, newest first)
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

  app.get('/run-estimates', { schema: { response: { 200: RunEstimatesResponse } } }, async (req) => {
    const { workspaceId } = await getContext(container, req);
    return service.estimates(workspaceId);
  });
}
