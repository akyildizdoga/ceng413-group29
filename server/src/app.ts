import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { API_BASE_PATH } from '@ripple/shared';
import type { Db } from './db/client.js';
import { apiNotFound, errorHandler } from './http/errors.js';
import type { Logger } from './logger.js';
import { epicsRouter } from './modules/epics/epics.routes.js';
import { healthRouter } from './modules/health/health.routes.js';
import { metaRouter } from './modules/meta/meta.routes.js';
import { projectsRouter } from './modules/projects/projects.routes.js';
import { requirementsRouter } from './modules/requirements/requirements.routes.js';
import { runsRouter } from './modules/runs/runs.routes.js';
import { sprintsRouter } from './modules/sprints/sprints.routes.js';
import { testCasesRouter } from './modules/test-cases/test-cases.routes.js';
import { mountClient } from './static.js';

export interface AppDeps {
  /** Drizzle database (db/client.ts). Feature routers pass it to their services. */
  db: Db;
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
  // One router per feature module; each declares its full paths below /api/v1 (docs/API.md).
  // Owners fill in their own router file; only stream A edits this list.
  api.use(projectsRouter(deps));
  api.use(epicsRouter(deps));
  api.use(requirementsRouter(deps));
  api.use(testCasesRouter(deps));
  api.use(runsRouter(deps));
  api.use(sprintsRouter(deps));
  app.use(API_BASE_PATH, api);
  // Every unmatched /api path (any version, any method) gets the JSON 404, never the SPA or Express HTML page.
  app.use('/api', apiNotFound);

  if (deps.clientDistDir) mountClient(app, deps.clientDistDir);

  app.use(errorHandler);
  return app;
}
