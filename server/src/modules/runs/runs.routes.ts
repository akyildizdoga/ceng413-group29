import { Router } from 'express';
import { z } from 'zod';
import { idSchema, recordStepResultSchema, startRunSchema } from '@ripple/shared';
import type { AppDeps } from '../../app.js';
import { parseBody, parseParams } from '../../http/validate.js';
import {
  abortRun,
  completeRun,
  getRun,
  listRequirementRuns,
  listSprintRuns,
  listTestCaseRuns,
  recordStepResult,
  startRun,
} from './runs.service.js';

const testCaseParams = z.object({ testCaseId: idSchema });
const runParams = z.object({ runId: idSchema });
const requirementParams = z.object({ requirementId: idSchema });
const sprintParams = z.object({ sprintId: idSchema });
// Step positions are 1..n (INVARIANTS 24); at most 9 digits, so the number always fits the integer column.
const stepParams = z.object({
  runId: idSchema,
  position: z
    .string()
    .regex(/^[1-9][0-9]{0,8}$/, 'position must be a whole number from 1')
    .transform(Number),
});

/**
 * Test runs, step results and history (FR-18 - FR-21, FR-24). Owner: stream D. Mounted under /api/v1
 * by app.ts; declare full paths, e.g. router.post('/test-cases/:testCaseId/runs', ...). Endpoints: docs/API.md.
 * Express 5 passes errors thrown in async handlers to the shared error handler (http/errors.ts).
 */
export function runsRouter(deps: AppDeps): Router {
  const router = Router();

  // FR-18: start a run of a test case. 201 with the new run and its copied steps.
  router.post('/test-cases/:testCaseId/runs', async (req, res) => {
    const { testCaseId } = parseParams(testCaseParams, req.params);
    const input = parseBody(startRunSchema, req.body);
    res.status(201).json(await startRun(deps.db, testCaseId, input));
  });

  // FR-18 / FR-24: one run with its step results, in step order.
  router.get('/runs/:runId', async (req, res) => {
    const { runId } = parseParams(runParams, req.params);
    res.json(await getRun(deps.db, runId));
  });

  // FR-19: record (or re-record) one step of a run in progress. The run with all its steps.
  router.put('/runs/:runId/steps/:position', async (req, res) => {
    const { runId, position } = parseParams(stepParams, req.params);
    const input = parseBody(recordStepResultSchema, req.body);
    res.json(await recordStepResult(deps.db, runId, position, input));
  });

  // FR-19: finish a run in progress. Complete needs every step recorded; abort does not.
  router.post('/runs/:runId/complete', async (req, res) => {
    const { runId } = parseParams(runParams, req.params);
    res.json(await completeRun(deps.db, runId));
  });

  router.post('/runs/:runId/abort', async (req, res) => {
    const { runId } = parseParams(runParams, req.params);
    res.json(await abortRun(deps.db, runId));
  });

  // FR-24: every run of a test case, newest first.
  router.get('/test-cases/:testCaseId/runs', async (req, res) => {
    const { testCaseId } = parseParams(testCaseParams, req.params);
    res.json(await listTestCaseRuns(deps.db, testCaseId));
  });

  // FR-24: runs that counted for a requirement (links as at run start), newest first.
  router.get('/requirements/:requirementId/runs', async (req, res) => {
    const { requirementId } = parseParams(requirementParams, req.params);
    res.json(await listRequirementRuns(deps.db, requirementId));
  });

  // FR-24: runs tagged with a sprint, newest first.
  router.get('/sprints/:sprintId/runs', async (req, res) => {
    const { sprintId } = parseParams(sprintParams, req.params);
    res.json(await listSprintRuns(deps.db, sprintId));
  });

  return router;
}
