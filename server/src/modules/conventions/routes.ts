import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ConventionStatus } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { NotFoundError } from '../../platform/errors.js';
import { ConventionsService } from './service.js';

/**
 * Conventions module (L02 homework).
 *   GET   /repos/:id/conventions           → candidates + last scan time
 *   POST  /repos/:id/conventions/extract   → one model call, evidence checked by code
 *   PATCH /conventions/:id                 → accept / reject / edit the rule text
 */

const UpdateConventionBody = z
  .object({
    rule: z.string().trim().min(1).max(1000).optional(),
    status: ConventionStatus.optional(),
  })
  .refine((b) => b.rule !== undefined || b.status !== undefined, { message: 'Nothing to update' });

export default async function conventionsRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = new ConventionsService(app.container);

  app.get('/repos/:id/conventions', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.getState(workspaceId, req.params.id);
  });

  app.post('/repos/:id/conventions/extract', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.extract(workspaceId, req.params.id);
  });

  app.patch(
    '/conventions/:id',
    { schema: { params: IdParams, body: UpdateConventionBody } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      const row = await service.update(workspaceId, req.params.id, req.body);
      if (!row) throw new NotFoundError('Convention not found');
      return row;
    },
  );
}
