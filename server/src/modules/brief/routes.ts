import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { getContext } from '../_shared/context.js';
import { BriefService } from './service.js';

const PrParams = z.object({ id: z.string().uuid() });

/**
 * PR brief module.
 *   GET  /pulls/:id/brief  → PrBriefRecord | null (never calls the LLM)
 *   POST /pulls/:id/brief  → PrBriefRecord (generate or regenerate; one LLM call)
 * A PR outside the caller's workspace is 404 for both; a PR without changed
 * files is 422 (`details.reason = no_changed_files`).
 */
export default async function briefRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = new BriefService(app.container, app.log);

  app.get('/pulls/:id/brief', { schema: { params: PrParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.get(workspaceId, req.params.id);
  });

  app.post(
    '/pulls/:id/brief',
    { schema: { params: PrParams }, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.generate(workspaceId, req.params.id);
    },
  );
}
