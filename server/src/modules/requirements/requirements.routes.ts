import { Router } from 'express';
import type { AppDeps } from '../../app.js';

/**
 * Requirements and acceptance criteria (FR-05 - FR-07). Owner: stream B. Mounted under /api/v1 by
 * app.ts; declare full paths, e.g. router.get('/projects/:projectId/requirements', ...). Endpoints: docs/API.md.
 */
export function requirementsRouter(_deps: AppDeps): Router {
  const router = Router();
  return router;
}
