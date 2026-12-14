import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { API_BASE_PATH } from '@ripple/shared';
import type { Logger } from './logger.js';
import { apiNotFound, errorHandler } from './middleware/errors.js';
import { healthRouter } from './modules/health/health.routes.js';
import { metaRouter } from './modules/meta/meta.routes.js';
import { mountClient } from './static.js';

export interface AppDeps {
  logger: Logger;
  version: string;
  isAcceptingTraffic: () => boolean;
  checkDatabase: () => Promise<boolean>;
  /** Folder with the Vite build; omitted in API-only tests. */
  clientDistDir?: string;
}

export function createApp(deps: AppDeps): Express {
  const app = express();
  app.disable('x-powered-by');

  // Probes first: unauthenticated, unlogged, before any other middleware (VibeHub platform rule 1).
  app.use(healthRouter(deps));

  app.use(
    pinoHttp({
      logger: deps.logger,
      autoLogging: { ignore: (req) => req.url === '/healthz' || req.url === '/readyz' },
    }),
  );
  app.use(helmet());
  app.use(express.json({ limit: '1mb' }));

  const api = express.Router();
  api.use(metaRouter(deps));
  // Feature routers (projects, epics, requirements, ...) are mounted here in later phases.
  app.use(API_BASE_PATH, api);
  // Every unmatched /api path (any version, any method) gets the JSON 404, never the SPA or Express HTML page.
  app.use('/api', apiNotFound);

  if (deps.clientDistDir) mountClient(app, deps.clientDistDir);

  app.use(errorHandler);
  return app;
}
