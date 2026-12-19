import { Router } from 'express';
import { z } from 'zod';
import { createProjectSchema, idSchema, updateProjectSchema } from '@ripple/shared';
import type { AppDeps } from '../../app.js';
import { parseBody, parseParams, parseQuery } from '../../http/validate.js';
import { createProject, getProject, listProjects, setProjectArchived, updateProject } from './projects.service.js';

const projectParamsSchema = z.object({ projectId: idSchema });
const projectListQuerySchema = z.strictObject({
  includeArchived: z.stringbool().default(false),
});

/**
 * Projects (FR-01, FR-02). Owner: stream B. Mounted under /api/v1 by app.ts; declare full paths,
 * e.g. router.get('/projects', ...). Endpoints: docs/API.md.
 */
export function projectsRouter(deps: AppDeps): Router {
  const router = Router();

  router.get('/projects', async (req, res) => {
    const query = parseQuery(projectListQuerySchema, req.query);
    const projects = await listProjects(deps.db, query.includeArchived);
    res.json(projects);
  });

  router.post('/projects', async (req, res) => {
    const input = parseBody(createProjectSchema, req.body);
    const project = await createProject(deps.db, input);
    res.status(201).json(project);
  });

  router.get('/projects/:projectId', async (req, res) => {
    const { projectId } = parseParams(projectParamsSchema, req.params);
    const project = await getProject(deps.db, projectId);
    res.json(project);
  });

  router.patch('/projects/:projectId', async (req, res) => {
    const { projectId } = parseParams(projectParamsSchema, req.params);
    const input = parseBody(updateProjectSchema, req.body);
    const project = await updateProject(deps.db, projectId, input);
    res.json(project);
  });

  router.post('/projects/:projectId/archive', async (req, res) => {
    const { projectId } = parseParams(projectParamsSchema, req.params);
    const project = await setProjectArchived(deps.db, projectId, true);
    res.json(project);
  });

  router.post('/projects/:projectId/unarchive', async (req, res) => {
    const { projectId } = parseParams(projectParamsSchema, req.params);
    const project = await setProjectArchived(deps.db, projectId, false);
    res.json(project);
  });

  return router;
}
