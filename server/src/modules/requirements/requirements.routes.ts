import { Router } from 'express';
import { z } from 'zod';
import {
  acceptanceCriterionInputSchema,
  createRequirementSchema,
  idSchema,
  reorderSchema,
  requirementFilterSchema,
  updateRequirementSchema,
} from '@ripple/shared';
import type { AppDeps } from '../../app.js';
import { parseBody, parseParams, parseQuery } from '../../http/validate.js';
import {
  createCriterion,
  createRequirement,
  deleteCriterion,
  getRequirement,
  listCriteria,
  listRequirements,
  reorderCriteria,
  setRequirementArchived,
  updateCriterion,
  updateRequirement,
} from './requirements.service.js';

const projectParamsSchema = z.object({ projectId: idSchema });
const requirementParamsSchema = z.object({ requirementId: idSchema });
const criterionParamsSchema = z.object({ criterionId: idSchema });

/**
 * Requirements and acceptance criteria (FR-05 - FR-07). Owner: stream B. Mounted under /api/v1 by
 * app.ts; declare full paths, e.g. router.get('/projects/:projectId/requirements', ...). Endpoints: docs/API.md.
 */
export function requirementsRouter(deps: AppDeps): Router {
  const router = Router();

  router.get('/projects/:projectId/requirements', async (req, res) => {
    const { projectId } = parseParams(projectParamsSchema, req.params);
    const filter = parseQuery(requirementFilterSchema, req.query);
    const requirements = await listRequirements(deps.db, projectId, filter);
    res.json(requirements);
  });

  router.post('/projects/:projectId/requirements', async (req, res) => {
    const { projectId } = parseParams(projectParamsSchema, req.params);
    const input = parseBody(createRequirementSchema, req.body);
    const requirement = await createRequirement(deps.db, projectId, input);
    res.status(201).json(requirement);
  });

  router.get('/requirements/:requirementId', async (req, res) => {
    const { requirementId } = parseParams(requirementParamsSchema, req.params);
    const requirement = await getRequirement(deps.db, requirementId);
    res.json(requirement);
  });

  router.patch('/requirements/:requirementId', async (req, res) => {
    const { requirementId } = parseParams(requirementParamsSchema, req.params);
    const input = parseBody(updateRequirementSchema, req.body);
    const requirement = await updateRequirement(deps.db, requirementId, input);
    res.json(requirement);
  });

  router.post('/requirements/:requirementId/archive', async (req, res) => {
    const { requirementId } = parseParams(requirementParamsSchema, req.params);
    const requirement = await setRequirementArchived(deps.db, requirementId, true);
    res.json(requirement);
  });

  router.post('/requirements/:requirementId/unarchive', async (req, res) => {
    const { requirementId } = parseParams(requirementParamsSchema, req.params);
    const requirement = await setRequirementArchived(deps.db, requirementId, false);
    res.json(requirement);
  });

  router.get('/requirements/:requirementId/criteria', async (req, res) => {
    const { requirementId } = parseParams(requirementParamsSchema, req.params);
    const criteria = await listCriteria(deps.db, requirementId);
    res.json(criteria);
  });

  router.post('/requirements/:requirementId/criteria', async (req, res) => {
    const { requirementId } = parseParams(requirementParamsSchema, req.params);
    const input = parseBody(acceptanceCriterionInputSchema, req.body);
    const criterion = await createCriterion(deps.db, requirementId, input);
    res.status(201).json(criterion);
  });

  router.patch('/criteria/:criterionId', async (req, res) => {
    const { criterionId } = parseParams(criterionParamsSchema, req.params);
    const input = parseBody(acceptanceCriterionInputSchema, req.body);
    const criterion = await updateCriterion(deps.db, criterionId, input);
    res.json(criterion);
  });

  router.delete('/criteria/:criterionId', async (req, res) => {
    const { criterionId } = parseParams(criterionParamsSchema, req.params);
    await deleteCriterion(deps.db, criterionId);
    res.status(204).end();
  });

  router.put('/requirements/:requirementId/criteria/order', async (req, res) => {
    const { requirementId } = parseParams(requirementParamsSchema, req.params);
    const input = parseBody(reorderSchema, req.body);
    await reorderCriteria(deps.db, requirementId, input.ids);
    res.status(204).end();
  });

  return router;
}
