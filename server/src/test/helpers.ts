import { createLogger } from '../logger.js';

export const silentLogger = createLogger('silent');

/**
 * Integration tests use TEST_DATABASE_URL only - a disposable database (local compose or the CI service).
 * They never touch DATABASE_URL, so the shared VibeHub database cannot be affected.
 */
export const testDatabaseUrl: string | undefined = (() => {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return undefined;
  if (process.env.DATABASE_URL && url === process.env.DATABASE_URL) {
    throw new Error('TEST_DATABASE_URL must not equal DATABASE_URL');
  }
  return url;
})();
