import { Router } from 'express';
import type { AppDeps } from '../../app.js';

/**
 * Sprints, membership and the sprint board (FR-14 - FR-17, FR-22, FR-23). Owner: stream A. Mounted
 * under /api/v1 by app.ts; declare full paths, e.g. router.get('/projects/:projectId/sprints', ...).
 */
export function sprintsRouter(_deps: AppDeps): Router {
  const router = Router();
  return router;
}
