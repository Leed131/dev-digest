import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import {
  CiAgentOverview,
  CiExport,
  CiExportInput,
  CiPreview,
  CiPreviewInput,
  CiRun,
  CiRunsQuery,
  CiSyncResult,
} from '@devdigest/shared';
import { z } from 'zod';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { CiService } from './service.js';

/**
 * Export to CI + CI Runs.
 *   POST /agents/:id/ci/preview     → files that would be committed
 *   POST /agents/:id/ci/export      → one commit on devdigest/ci + PR
 *   POST /agents/:id/ci/export.zip  → same files as a zip (no GitHub write)
 *   GET  /agents/:id/ci             → installations + fail-on + recent runs
 *   GET  /ci/runs                   → workspace CI runs (filters agent/repo)
 *   POST /ci/sync                   → pull completed runs + artifacts from GitHub
 * No route accepts results pushed from CI (AC-35): results are only pulled.
 */
export default async function ciRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = new CiService(app.container);

  app.post(
    '/agents/:id/ci/preview',
    { schema: { params: IdParams, body: CiPreviewInput, response: { 200: CiPreview } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.preview(workspaceId, req.params.id, req.body);
    },
  );

  app.post(
    '/agents/:id/ci/export',
    { schema: { params: IdParams, body: CiExportInput, response: { 200: CiExport } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.exportPr(workspaceId, req.params.id, req.body);
    },
  );

  app.post(
    '/agents/:id/ci/export.zip',
    { schema: { params: IdParams, body: CiExportInput } },
    async (req, reply) => {
      const { workspaceId } = await getContext(app.container, req);
      const { zip, filename } = await service.exportZip(workspaceId, req.params.id, req.body);
      reply.type('application/zip').header('content-disposition', `attachment; filename="${filename}"`);
      return Buffer.from(zip);
    },
  );

  app.get(
    '/agents/:id/ci',
    { schema: { params: IdParams, response: { 200: CiAgentOverview } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.agentOverview(workspaceId, req.params.id);
    },
  );

  app.get(
    '/ci/runs',
    { schema: { querystring: CiRunsQuery, response: { 200: z.array(CiRun) } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.listRuns(workspaceId, req.query);
    },
  );

  app.post('/ci/sync', { schema: { response: { 200: CiSyncResult } } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.sync(workspaceId);
  });
}
