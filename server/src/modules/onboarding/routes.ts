import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { getContext } from '../_shared/context.js';
import { OnboardingService } from './service.js';

const RepoParams = z.object({ repoId: z.string().uuid() });

/**
 * Onboarding module.
 *   GET  /repos/:repoId/onboarding           → { tour | null, index } (no LLM call)
 *   POST /repos/:repoId/onboarding/generate  → OnboardingTour (at most one LLM call)
 * A repo outside the caller's workspace is 404 for both.
 */
export default async function onboardingRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = new OnboardingService(app.container, app.log);

  app.get('/repos/:repoId/onboarding', { schema: { params: RepoParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.get(workspaceId, req.params.repoId);
  });

  app.post(
    '/repos/:repoId/onboarding/generate',
    { schema: { params: RepoParams }, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } },
    async (req) => {
      const { workspaceId } = await getContext(app.container, req);
      return service.generate(workspaceId, req.params.repoId);
    },
  );
}
