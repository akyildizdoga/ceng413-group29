import { Router } from 'express';
import type { AppDeps } from '../../app.js';

/**
 * Test runs, step results and history (FR-18 - FR-21, FR-24). Owner: stream D. Mounted under /api/v1
 * by app.ts; declare full paths, e.g. router.post('/test-cases/:testCaseId/runs', ...). Endpoints: docs/API.md.
 */
export function runsRouter(_deps: AppDeps): Router {
  const router = Router();
  return router;
}
