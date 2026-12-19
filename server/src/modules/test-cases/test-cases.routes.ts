import { Router } from 'express';
import {
  copyTestCaseSchema,
  createTestCaseSchema,
  createTestStepSchema,
  reorderSchema,
  updateTestCaseSchema,
  updateTestStepSchema,
  idSchema,
} from '@ripple/shared';
import { z } from 'zod';
import type { AppDeps } from '../../app.js';
import { parseBody, parseParams, parseQuery } from '../../http/validate.js';
import { getTestStatuses } from '../runs/status.service.js';
import {
  createTestCase,
  createTestStep,
  copyTestCase,
  deleteTestStep,
  getTestCase,
  linkRequirementTestCase,
  listTestCasesWithStatus,
  listTestSteps,
  reorderTestSteps,
  requirementTestCases,
  setTestCaseArchived,
  testCaseRequirements,
  unlinkRequirementTestCase,
  updateTestCaseById,
  updateTestStep,
} from './test-cases.service.js';

const projectParams = z.strictObject({ projectId: idSchema });
const testCaseParams = z.strictObject({ testCaseId: idSchema });
const stepParams = z.strictObject({ stepId: idSchema });
const requirementTestParams = z.strictObject({ requirementId: idSchema, testCaseId: idSchema });
const requirementParams = z.strictObject({ requirementId: idSchema });

export function testCasesRouter(deps: AppDeps): Router {
  const router = Router();

  router.get('/projects/:projectId/test-cases', async (req, res) => {
    const { projectId } = parseParams(projectParams, req.params);
    const { includeArchived } = parseQuery(
      z.strictObject({ includeArchived: z.stringbool().default(false) }),
      req.query,
    );
    res.json(await listTestCasesWithStatus(deps.db, projectId, includeArchived));
  });

  router.post('/projects/:projectId/test-cases', async (req, res) => {
    const { projectId } = parseParams(projectParams, req.params);
    const input = parseBody(createTestCaseSchema, req.body);
    res.status(201).json(await createTestCase(deps.db, projectId, input));
  });

  router.get('/test-cases/:testCaseId', async (req, res) => {
    const { testCaseId } = parseParams(testCaseParams, req.params);
    const testCase = await getTestCase(deps.db, testCaseId);
    const statuses = await getTestStatuses(deps.db, [testCaseId]);
    res.json({ ...testCase, status: statuses.get(testCaseId)! });
  });

  router.patch('/test-cases/:testCaseId', async (req, res) => {
    const { testCaseId } = parseParams(testCaseParams, req.params);
    const input = parseBody(updateTestCaseSchema, req.body);
    const testCase = await updateTestCaseById(deps.db, testCaseId, input);
    const statuses = await getTestStatuses(deps.db, [testCaseId]);
    res.json({ ...testCase, status: statuses.get(testCaseId)! });
  });

  router.post('/test-cases/:testCaseId/archive', async (req, res) => {
    const { testCaseId } = parseParams(testCaseParams, req.params);
    res.json(await setTestCaseArchived(deps.db, testCaseId, true));
  });

  router.post('/test-cases/:testCaseId/unarchive', async (req, res) => {
    const { testCaseId } = parseParams(testCaseParams, req.params);
    res.json(await setTestCaseArchived(deps.db, testCaseId, false));
  });

  router.get('/test-cases/:testCaseId/steps', async (req, res) => {
    const { testCaseId } = parseParams(testCaseParams, req.params);
    res.json(await listTestSteps(deps.db, testCaseId));
  });

  router.post('/test-cases/:testCaseId/steps', async (req, res) => {
    const { testCaseId } = parseParams(testCaseParams, req.params);
    const input = parseBody(createTestStepSchema, req.body);
    res.status(201).json(await createTestStep(deps.db, testCaseId, input));
  });

  router.patch('/steps/:stepId', async (req, res) => {
    const { stepId } = parseParams(stepParams, req.params);
    const input = parseBody(updateTestStepSchema, req.body);
    res.json(await updateTestStep(deps.db, stepId, input));
  });

  router.delete('/steps/:stepId', async (req, res) => {
    const { stepId } = parseParams(stepParams, req.params);
    await deleteTestStep(deps.db, stepId);
    res.status(204).end();
  });

  router.put('/test-cases/:testCaseId/steps/order', async (req, res) => {
    const { testCaseId } = parseParams(testCaseParams, req.params);
    const input = parseBody(reorderSchema, req.body);
    await reorderTestSteps(deps.db, testCaseId, input.ids);
    res.status(204).end();
  });

  router.get('/requirements/:requirementId/tests', async (req, res) => {
    const { requirementId } = parseParams(requirementParams, req.params);
    res.json(await requirementTestCases(deps.db, requirementId));
  });

  router.get('/test-cases/:testCaseId/requirements', async (req, res) => {
    const { testCaseId } = parseParams(testCaseParams, req.params);
    res.json(await testCaseRequirements(deps.db, testCaseId));
  });

  router.put('/requirements/:requirementId/tests/:testCaseId', async (req, res) => {
    const { requirementId, testCaseId } = parseParams(requirementTestParams, req.params);
    await linkRequirementTestCase(deps.db, requirementId, testCaseId);
    res.status(204).end();
  });

  router.delete('/requirements/:requirementId/tests/:testCaseId', async (req, res) => {
    const { requirementId, testCaseId } = parseParams(requirementTestParams, req.params);
    await unlinkRequirementTestCase(deps.db, requirementId, testCaseId);
    res.status(204).end();
  });

  router.post('/test-cases/:testCaseId/copy', async (req, res) => {
    const { testCaseId } = parseParams(testCaseParams, req.params);
    const input = parseBody(copyTestCaseSchema, req.body);
    res.status(201).json(await copyTestCase(deps.db, testCaseId, input));
  });

  return router;
}
