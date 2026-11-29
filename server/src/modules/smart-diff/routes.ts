import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { SmartDiffResponse } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { SmartDiffService } from './service.js';

/** Smart Diff module. GET /pulls/:id/smart-diff → PR files grouped by role. */
export default async function smartDiffRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = new SmartDiffService(app.container);

  app.get(
    '/pulls/:id/smart-diff',
    { schema: { params: IdParams, response: { 200: SmartDiffResponse } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      const diff = await service.get(workspaceId, req.params.id);
      req.log.debug(
        { prId: req.params.id, files: diff.groups.reduce((n, g) => n + g.files.length, 0), groups: diff.groups.length },
        'smart-diff built',
      );
      return diff;
    },
  );
}
