import { Router } from 'express';

export interface HealthDeps {
  /** False before startup (migrations) finishes and after SIGTERM, so traffic is routed elsewhere. */
  isAcceptingTraffic: () => boolean;
  checkDatabase: () => Promise<boolean>;
}

/**
 * VibeHub probes - unauthenticated and registered before any other middleware.
 * /healthz (liveness): the process is running; never depends on the database,
 *   so a database outage does not make the platform restart healthy pods.
 * /readyz (readiness): this instance can serve requests right now.
 */
export function healthRouter(deps: HealthDeps): Router {
  const router = Router();

  router.get('/healthz', (_req, res) => {
    res.set('Cache-Control', 'no-store').json({ status: 'ok' });
  });

  router.get('/readyz', async (_req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!deps.isAcceptingTraffic()) {
      res.status(503).json({ status: 'not_ready', reason: 'starting_or_stopping' });
      return;
    }
    if (!(await deps.checkDatabase())) {
      res.status(503).json({ status: 'not_ready', reason: 'database_unavailable' });
      return;
    }
    res.json({ status: 'ready' });
  });

  return router;
}
