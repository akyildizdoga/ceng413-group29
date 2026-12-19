import { Router } from 'express';
import { z } from 'zod';
import { idSchema, startRunSchema } from '@ripple/shared';
import type { AppDeps } from '../../app.js';
import { parseBody, parseParams } from '../../http/validate.js';
import { getRun, listTestCaseRuns, startRun } from './runs.service.js';

const testCaseParams = z.object({ testCaseId: idSchema });
const runParams = z.object({ runId: idSchema });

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

  // FR-24: every run of a test case, newest first.
  router.get('/test-cases/:testCaseId/runs', async (req, res) => {
    const { testCaseId } = parseParams(testCaseParams, req.params);
    res.json(await listTestCaseRuns(deps.db, testCaseId));
  });

  return router;
}
