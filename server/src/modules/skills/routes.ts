import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { SkillSource, SkillType } from '@devdigest/shared';
import { getContext } from '../_shared/context.js';
import { IdParams } from '../_shared/schemas.js';
import { NotFoundError } from '../../platform/errors.js';
import { SkillsService } from './service.js';
import { IMPORT_BODY_LIMIT, MAX_SKILL_BODY_CHARS } from './constants.js';

/**
 * Skills module.
 *   GET    /skills                  → list (with agents_count)
 *   GET    /skills/:id              → one skill
 *   POST   /skills                  → create (manual, `imported` after a preview, or `extracted` from conventions)
 *   PUT    /skills/:id              → edit / toggle enabled (body change → new version)
 *   DELETE /skills/:id              → delete (links cascade)
 *   POST   /skills/import/preview   → parse an uploaded .md/.zip, return a preview (NOT saved)
 *   POST   /skills/import/url       → fetch an https .md/.zip URL, same preview (NOT saved)
 *   GET    /skills/:id/versions     → body snapshots, newest first
 *   POST   /skills/:id/versions/:version/restore → old body saved as a NEW version
 */

const Name = z.string().trim().min(1).max(80);
const Body = z.string().trim().min(1).max(MAX_SKILL_BODY_CHARS);

const CreateSkillBody = z.object({
  name: Name,
  description: z.string().max(500).default(''),
  type: SkillType,
  body: Body,
  source: z.enum(['manual', 'imported', 'imported_url', 'extracted'] as const satisfies readonly SkillSource[]).optional(),
  enabled: z.boolean().optional(),
  /** Files the skill was extracted from (source `extracted`). */
  evidence_files: z.array(z.string().max(500)).max(100).optional(),
});

const UpdateSkillBody = z.object({
  name: Name.optional(),
  description: z.string().max(500).optional(),
  type: SkillType.optional(),
  body: Body.optional(),
  enabled: z.boolean().optional(),
});

const ImportPreviewBody = z.object({
  filename: z.string().min(1).max(255),
  content_base64: z.string().min(1),
});

const VersionParams = z.object({
  id: z.string().uuid(),
  version: z.coerce.number().int().min(1),
});

const ImportUrlBody = z.object({
  url: z.string().trim().min(1).max(2048),
});

export default async function skillsRoutes(appBase: FastifyInstance) {
  const app = appBase.withTypeProvider<ZodTypeProvider>();
  const service = new SkillsService(app.container);

  app.get('/skills', async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    return service.list(workspaceId);
  });

  app.get('/skills/:id', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    const skill = await service.get(workspaceId, req.params.id);
    if (!skill) throw new NotFoundError('Skill not found');
    return skill;
  });

  app.post('/skills', { schema: { body: CreateSkillBody } }, async (req, reply) => {
    const { workspaceId } = await getContext(app.container, req);
    const skill = await service.create(workspaceId, req.body);
    reply.status(201);
    return skill;
  });

  app.put('/skills/:id', { schema: { params: IdParams, body: UpdateSkillBody } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    const skill = await service.update(workspaceId, req.params.id, req.body);
    if (!skill) throw new NotFoundError('Skill not found');
    return skill;
  });

  app.delete('/skills/:id', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    const ok = await service.delete(workspaceId, req.params.id);
    if (!ok) throw new NotFoundError('Skill not found');
    return { ok: true };
  });

  app.post(
    '/skills/import/preview',
    { schema: { body: ImportPreviewBody }, bodyLimit: IMPORT_BODY_LIMIT },
    async (req) => {
      await getContext(app.container, req);
      return service.previewImport(req.body.filename, req.body.content_base64);
    },
  );

  app.post('/skills/import/url', { schema: { body: ImportUrlBody } }, async (req) => {
    await getContext(app.container, req);
    return service.previewImportFromUrl(req.body.url);
  });

  app.get('/skills/:id/versions', { schema: { params: IdParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    const versions = await service.listVersions(workspaceId, req.params.id);
    if (!versions) throw new NotFoundError('Skill not found');
    return versions;
  });

  app.post('/skills/:id/versions/:version/restore', { schema: { params: VersionParams } }, async (req) => {
    const { workspaceId } = await getContext(app.container, req);
    const skill = await service.restoreVersion(workspaceId, req.params.id, req.params.version);
    if (skill === 'no-version') throw new NotFoundError('Version not found');
    if (!skill) throw new NotFoundError('Skill not found');
    return skill;
  });
}
