import { Router } from 'express';
import type { AppDeps } from '../../app.js';

/**
 * Epics (FR-03, FR-04). Owner: stream B. Mounted under /api/v1 by app.ts; declare full paths,
 * e.g. router.get('/projects/:projectId/epics', ...). Endpoints: docs/API.md.
 */
export function epicsRouter(_deps: AppDeps): Router {
  const router = Router();
  return router;
}
