import { Router } from 'express';
import { APP_NAME, type AppInfo } from '@ripple/shared';

export interface MetaDeps {
  version: string;
  checkDatabase: () => Promise<boolean>;
}

/** GET /api/v1/meta - non-sensitive app info used by the landing page. */
export function metaRouter(deps: MetaDeps): Router {
  const router = Router();
  router.get('/meta', async (_req, res) => {
    const info: AppInfo = {
      name: APP_NAME,
      version: deps.version,
      database: (await deps.checkDatabase()) ? 'up' : 'down',
    };
    res.set('Cache-Control', 'no-store').json(info);
  });
  return router;
}
