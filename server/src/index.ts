import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { createDb } from './db/client.js';
import { checkDatabase, createPool } from './db/pool.js';
import { runMigrations } from './db/migrate.js';
import { loadLocalEnvFile } from './env-file.js';
import { createShutdown } from './lifecycle.js';
import { createLogger, type Logger } from './logger.js';

const serverRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATION_ATTEMPTS = 10;
const MIGRATION_RETRY_MS = 3_000;

function readVersion(): string {
  const pkg = JSON.parse(readFileSync(resolve(serverRoot, 'package.json'), 'utf8')) as { version?: string };
  return pkg.version ?? '0.0.0';
}

/** Retries while the database is still starting; the pod stays live (healthz) but not ready (readyz). */
async function migrateWithRetry(run: () => Promise<unknown>, logger: Logger): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await run();
      return;
    } catch (err) {
      if (attempt >= MIGRATION_ATTEMPTS) throw err;
      logger.warn(
        { attempt, err: err instanceof Error ? err.message : String(err) },
        'migration attempt failed; retrying',
      );
      await sleep(MIGRATION_RETRY_MS);
    }
  }
}

async function main(): Promise<void> {
  loadLocalEnvFile();
  const config = loadConfig(process.env);
  const logger = createLogger(config.logLevel);
  const pool = createPool(config.databaseUrl, config.dbPoolMax, logger);

  const state = { ready: false, stopping: false };
  const app = createApp({
    db: createDb(pool),
    logger,
    version: readVersion(),
    isAcceptingTraffic: () => state.ready && !state.stopping,
    checkDatabase: () => checkDatabase(pool),
    clientDistDir: config.clientDistDir ?? resolve(serverRoot, '../client/dist'),
  });

  // Listen first so liveness passes while migrations run; readiness waits for them.
  const server = app.listen(config.port, () => logger.info({ port: config.port }, 'Ripple server listening'));

  const shutdown = createShutdown({
    server,
    closeDatabase: () => pool.end(),
    logger,
    timeoutMs: config.shutdownTimeoutMs,
    markStopping: () => {
      state.stopping = true;
    },
    exit: (code) => process.exit(code),
  });
  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  process.once('SIGINT', () => void shutdown('SIGINT'));

  try {
    await migrateWithRetry(() => runMigrations(pool, logger), logger);
  } catch (err) {
    logger.fatal({ err }, 'database migrations failed; exiting');
    process.exit(1);
  }
  state.ready = true;
  logger.info('Ripple is ready');
}

main().catch((err: unknown) => {
  // Config errors never contain secret values (see config.ts).
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
