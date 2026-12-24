import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { AgentPerf, AgentStats } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { PeriodQuery, resolvePeriod } from './period.js';
import { PerformanceService } from './service.js';

/**
 * performance module (read-only; never starts a review or a model call).
 *   GET /agents/:id/stats      → AgentStats  (one agent, Stats tab)
 *   GET /agents/performance    → AgentPerf   (all agents, dashboard)
 * Both take the same period query and the same aggregation (aggregate.ts).
 */
export default async function performanceRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const { container } = app;
  const service = new PerformanceService(container);

  app.get(
    '/agents/:id/stats',
    { schema: { params: IdParams, querystring: PeriodQuery, response: { 200: AgentStats } } },
    async (req) => {
      const { workspaceId } = await getContext(container, req);
      return service.agentStats(workspaceId, req.params.id, resolvePeriod(req.query, new Date()));
    },
  );

  app.get(
    '/agents/performance',
    { schema: { querystring: PeriodQuery, response: { 200: AgentPerf } } },
    async (req) => {
      const { workspaceId } = await getContext(container, req);
      return service.performance(workspaceId, resolvePeriod(req.query, new Date()));
    },
  );
}
