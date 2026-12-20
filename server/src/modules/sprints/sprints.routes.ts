import { Router } from 'express';
import { z } from 'zod';
import { createSprintSchema, idSchema, updateSprintSchema } from '@ripple/shared';
import type { AppDeps } from '../../app.js';
import { parseBody, parseParams } from '../../http/validate.js';
import {
  addRequirement,
  completeSprint,
  createSprint,
  deleteSprint,
  getSprintBoard,
  getSprint,
  listSprintRequirements,
  listSprints,
  removeRequirement,
  startSprint,
  updateSprint,
} from './sprints.service.js';

const projectParams = z.object({ projectId: idSchema });
const sprintParams = z.object({ sprintId: idSchema });
const membershipParams = z.object({ sprintId: idSchema, requirementId: idSchema });

/**
 * Sprints and sprint membership (FR-14 - FR-17, FR-22, FR-23). Owner: stream A. Mounted under /api/v1 by app.ts.
 * Rules and locking: sprints.service.ts. Endpoints: docs/API.md.
 */
export function sprintsRouter(deps: AppDeps): Router {
  const { db } = deps;
  const router = Router();

  router.get('/projects/:projectId/sprints', async (req, res) => {
    const { projectId } = parseParams(projectParams, req.params);
    res.json(await listSprints(db, projectId));
  });

  router.post('/projects/:projectId/sprints', async (req, res) => {
    const { projectId } = parseParams(projectParams, req.params);
    const input = parseBody(createSprintSchema, req.body);
    res.status(201).json(await createSprint(db, projectId, input));
  });

  router.get('/sprints/:sprintId/board', async (req, res) => {
    const { sprintId } = parseParams(sprintParams, req.params);
    res.json(await getSprintBoard(db, sprintId));
  });

  router.get('/sprints/:sprintId', async (req, res) => {
    const { sprintId } = parseParams(sprintParams, req.params);
    res.json(await getSprint(db, sprintId));
  });

  router.patch('/sprints/:sprintId', async (req, res) => {
    const { sprintId } = parseParams(sprintParams, req.params);
    const input = parseBody(updateSprintSchema, req.body);
    res.json(await updateSprint(db, sprintId, input));
  });

  router.delete('/sprints/:sprintId', async (req, res) => {
    const { sprintId } = parseParams(sprintParams, req.params);
    await deleteSprint(db, sprintId);
    res.status(204).end();
  });

  router.post('/sprints/:sprintId/start', async (req, res) => {
    const { sprintId } = parseParams(sprintParams, req.params);
    res.json(await startSprint(db, sprintId));
  });

  router.post('/sprints/:sprintId/complete', async (req, res) => {
    const { sprintId } = parseParams(sprintParams, req.params);
    res.json(await completeSprint(db, sprintId));
  });

  router.get('/sprints/:sprintId/requirements', async (req, res) => {
    const { sprintId } = parseParams(sprintParams, req.params);
    res.json(await listSprintRequirements(db, sprintId));
  });

  router.put('/sprints/:sprintId/requirements/:requirementId', async (req, res) => {
    const { sprintId, requirementId } = parseParams(membershipParams, req.params);
    await addRequirement(db, sprintId, requirementId);
    res.status(204).end();
  });

  router.delete('/sprints/:sprintId/requirements/:requirementId', async (req, res) => {
    const { sprintId, requirementId } = parseParams(membershipParams, req.params);
    await removeRequirement(db, sprintId, requirementId);
    res.status(204).end();
  });

  return router;
}
