import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ContextDocPaths } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';

const ContentQuery = z.object({ path: z.string().min(1).max(300) });

/**
 * Project Context Folder (no LLM call anywhere in this module).
 *   GET /repos/:id/context-docs                → attachable .md documents at the default-branch tip
 *   GET /repos/:id/context-docs/content?path=  → preview (text + exact token count)
 *   GET|PUT /agents/:id/context-docs           → ordered attached paths + docs inherited from skills
 *   GET|PUT /skills/:id/context-docs           → ordered attached paths
 */
export default async function projectContextRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  // Composition root: the container owns the single service instance.
  const service = app.container.projectContext;

  app.get('/repos/:id/context-docs', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.list(workspaceId, req.params.id);
  });

  app.get(
    '/repos/:id/context-docs/content',
    { schema: { params: IdParams, querystring: ContentQuery } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.content(workspaceId, req.params.id, req.query.path);
    },
  );

  app.get('/agents/:id/context-docs', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.getAgent(workspaceId, req.params.id);
  });

  app.put(
    '/agents/:id/context-docs',
    { schema: { params: IdParams, body: ContextDocPaths } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.setAgent(workspaceId, req.params.id, req.body.paths);
    },
  );

  app.get('/skills/:id/context-docs', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.getSkill(workspaceId, req.params.id);
  });

  app.put(
    '/skills/:id/context-docs',
    { schema: { params: IdParams, body: ContextDocPaths } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.setSkill(workspaceId, req.params.id, req.body.paths);
    },
  );
}
