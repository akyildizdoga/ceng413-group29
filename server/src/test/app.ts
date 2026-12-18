import type { Express } from 'express';
import { createApp, type AppDeps } from '../app.js';
import type { Db } from '../db/client.js';
import { silentLogger } from './helpers.js';

/**
 * The real Express app on a test database, for Supertest:
 *   const res = await request(createTestApp(testDb.db)).get(`/api/v1/sprints/${id}`);
 * Probes report "ready"; the client build is not served.
 */
export function createTestApp(db: Db, overrides: Partial<AppDeps> = {}): Express {
  return createApp({
    db,
    logger: silentLogger,
    version: '0.0.0-test',
    isAcceptingTraffic: () => true,
    checkDatabase: async () => true,
    ...overrides,
  });
}
