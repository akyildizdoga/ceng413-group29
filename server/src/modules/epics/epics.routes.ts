import { Router } from 'express';
import { z } from 'zod';
import { createEpicSchema, idSchema, reorderSchema, updateEpicSchema } from '@ripple/shared';
import type { AppDeps } from '../../app.js';
import { parseBody, parseParams, parseQuery } from '../../http/validate.js';
import { createEpic, getEpic, listEpics, reorderEpics, setEpicArchived, updateEpic } from './epics.service.js';

const projectParamsSchema = z.object({ projectId: idSchema });
const epicParamsSchema = z.object({ epicId: idSchema });
const epicListQuerySchema = z.strictObject({
  includeArchived: z.stringbool().default(false),
});

/**
 * Epics (FR-03, FR-04). Owner: stream B. Mounted under /api/v1 by app.ts; declare full paths,
 * e.g. router.get('/projects/:projectId/epics', ...). Endpoints: docs/API.md.
 */
export function epicsRouter(deps: AppDeps): Router {
  const router = Router();

  router.get('/projects/:projectId/epics', async (req, res) => {
    const { projectId } = parseParams(projectParamsSchema, req.params);
    const query = parseQuery(epicListQuerySchema, req.query);
    const epics = await listEpics(deps.db, projectId, query.includeArchived);
    res.json(epics);
  });

  router.post('/projects/:projectId/epics', async (req, res) => {
    const { projectId } = parseParams(projectParamsSchema, req.params);
    const input = parseBody(createEpicSchema, req.body);
    const epic = await createEpic(deps.db, projectId, input);
    res.status(201).json(epic);
  });

  router.get('/epics/:epicId', async (req, res) => {
    const { epicId } = parseParams(epicParamsSchema, req.params);
    const epic = await getEpic(deps.db, epicId);
    res.json(epic);
  });

  router.patch('/epics/:epicId', async (req, res) => {
    const { epicId } = parseParams(epicParamsSchema, req.params);
    const input = parseBody(updateEpicSchema, req.body);
    const epic = await updateEpic(deps.db, epicId, input);
    res.json(epic);
  });

  router.post('/epics/:epicId/archive', async (req, res) => {
    const { epicId } = parseParams(epicParamsSchema, req.params);
    const epic = await setEpicArchived(deps.db, epicId, true);
    res.json(epic);
  });

  router.post('/epics/:epicId/unarchive', async (req, res) => {
    const { epicId } = parseParams(epicParamsSchema, req.params);
    const epic = await setEpicArchived(deps.db, epicId, false);
    res.json(epic);
  });

  router.put('/projects/:projectId/epics/order', async (req, res) => {
    const { projectId } = parseParams(projectParamsSchema, req.params);
    const input = parseBody(reorderSchema, req.body);
    await reorderEpics(deps.db, projectId, input.ids);
    res.status(204).end();
  });

  return router;
}
