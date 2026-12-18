import { Router } from 'express';
import type { AppDeps } from '../../app.js';

/**
 * Test cases, steps and requirement links (FR-08 - FR-13). Owner: stream C. Mounted under /api/v1 by
 * app.ts; declare full paths, e.g. router.get('/projects/:projectId/test-cases', ...). Endpoints: docs/API.md.
 */
export function testCasesRouter(_deps: AppDeps): Router {
  const router = Router();
  return router;
}
