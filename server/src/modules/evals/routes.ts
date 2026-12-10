import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import {
  EvalCaseDraft,
  EvalCaseListItem,
  EvalCaseRecord,
  EvalCaseUpsert,
  EvalPipelineDashboard,
  EvalRunDetail,
  EvalRunSummary,
  RunAllEvalsResult,
  StartEvalRunBody,
} from '@devdigest/shared';
import { z } from 'zod';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { EvalsService } from './service.js';

/**
 * L06 Eval Pipeline (spec: specs/eval-pipeline.md).
 *   POST   /findings/:id/eval-case/preview → case draft from a judged finding (not saved)
 *   GET    /agents/:id/eval-cases          → agent's cases + latest result
 *   POST   /agents/:id/eval-cases          → create case
 *   PATCH  /eval-cases/:id                 → edit case (name / expectations / status)
 *   DELETE /eval-cases/:id                 → delete case (past runs keep their snapshot)
 *   POST   /agents/:id/eval-runs           → start run on a frozen snapshot (202)
 *   GET    /agents/:id/eval-runs           → run history (newest first)
 *   GET    /eval-runs/:id                  → run detail (config, snapshot, per-case results)
 *   POST   /eval-runs/:id/promote          → restore prompt + model from the run
 *   GET    /eval/dashboard                 → all agents + recent runs
 *   POST   /eval/run-all                   → start a suite run for every agent with cases
 */
export default async function evalsRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = new EvalsService(app.container, { logger: app.log });

  app.post(
    '/findings/:id/eval-case/preview',
    { schema: { params: IdParams, response: { 200: EvalCaseDraft } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.previewFromFinding(workspaceId, req.params.id);
    },
  );

  app.get(
    '/agents/:id/eval-cases',
    { schema: { params: IdParams, response: { 200: z.array(EvalCaseListItem) } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.listCases(workspaceId, req.params.id);
    },
  );

  app.post(
    '/agents/:id/eval-cases',
    { schema: { params: IdParams, body: EvalCaseUpsert, response: { 201: EvalCaseRecord } } },
    async (req, reply) => {
      const { workspaceId } = await getContext(app.container, req);
      const created = await service.createCase(workspaceId, req.params.id, req.body);
      reply.status(201);
      return created;
    },
  );

  app.patch(
    '/eval-cases/:id',
    { schema: { params: IdParams, body: EvalCaseUpsert.partial(), response: { 200: EvalCaseRecord } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.updateCase(workspaceId, req.params.id, req.body);
    },
  );

  app.delete('/eval-cases/:id', { schema: { params: IdParams } }, async (req, reply) => {
    const { workspaceId } = await getContext(app.container, req);
    await service.deleteCase(workspaceId, req.params.id);
    reply.status(204);
    return null;
  });

  app.post(
    '/agents/:id/eval-runs',
    {
      schema: { params: IdParams, body: StartEvalRunBody.optional(), response: { 202: EvalRunSummary } },
    },
    async (req, reply) => {
      const { workspaceId } = await getContext(app.container, req);
      const run = await service.startRun(workspaceId, req.params.id, req.body ?? {});
      reply.status(202);
      return run;
    },
  );

  app.get(
    '/agents/:id/eval-runs',
    { schema: { params: IdParams, response: { 200: z.array(EvalRunSummary) } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.listRuns(workspaceId, req.params.id);
    },
  );

  app.get(
    '/eval-runs/:id',
    { schema: { params: IdParams, response: { 200: EvalRunDetail } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.getRun(workspaceId, req.params.id);
    },
  );

  app.post(
    '/eval-runs/:id/promote',
    {
      schema: {
        params: IdParams,
        response: { 200: z.object({ agent_id: z.string(), version: z.number().int() }) },
      },
    },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.promote(workspaceId, req.params.id);
    },
  );

  app.get('/eval/dashboard', { schema: { response: { 200: EvalPipelineDashboard } } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.dashboard(workspaceId);
  });

  app.post('/eval/run-all', { schema: { response: { 200: RunAllEvalsResult } } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.runAll(workspaceId);
  });
}
