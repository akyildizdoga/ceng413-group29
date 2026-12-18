import { Router } from 'express';
import type { AppDeps } from '../../app.js';

/**
 * Projects (FR-01, FR-02). Owner: stream B. Mounted under /api/v1 by app.ts; declare full paths,
 * e.g. router.get('/projects', ...). Endpoints: docs/API.md.
 */
export function projectsRouter(_deps: AppDeps): Router {
  const router = Router();
  return router;
}
