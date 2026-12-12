// `npm run db:migrate` - applies migrations to DATABASE_URL without starting the server (local development).
import { loadConfig } from '../config.js';
import { loadLocalEnvFile } from '../env-file.js';
import { createLogger } from '../logger.js';
import { createPool } from './pool.js';
import { runMigrations } from './migrate.js';

loadLocalEnvFile();
const config = loadConfig(process.env);
const logger = createLogger(config.logLevel);
const pool = createPool(config.databaseUrl, 1, logger);

try {
  await runMigrations(pool, logger);
} catch (err) {
  logger.error({ err }, 'migration failed');
  process.exitCode = 1;
} finally {
  await pool.end();
}
