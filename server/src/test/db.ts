import { randomBytes } from 'node:crypto';
import type pg from 'pg';
import { createDb, type Db } from '../db/client.js';
import { DEFAULT_MIGRATIONS_FOLDER, runMigrations } from '../db/migrate.js';
import { createPool } from '../db/pool.js';
import { silentLogger, testDatabaseUrl } from './helpers.js';

export interface TestDatabase {
  db: Db;
  /** Raw pool on the same database, for SQL the tests write by hand. */
  pool: pg.Pool;
  /** Closes the connections and drops the database. Call it in afterAll. */
  close: () => Promise<void>;
}

/**
 * A new, empty database with every migration applied, on the server of TEST_DATABASE_URL
 * (never DATABASE_URL). Each test file gets its own, so files never see each other's rows.
 * Use inside `describe.skipIf(!testDatabaseUrl)`.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  if (!testDatabaseUrl) throw new Error('TEST_DATABASE_URL is not set');
  const dbName = `ripple_it_${randomBytes(4).toString('hex')}`;
  const admin = createPool(testDatabaseUrl, 1, silentLogger);
  await admin.query(`CREATE DATABASE "${dbName}"`);

  const url = new URL(testDatabaseUrl);
  url.pathname = `/${dbName}`;
  // Several connections: some tests run transactions in parallel (locking tests).
  const pool = createPool(url.toString(), 4, silentLogger);
  await runMigrations(pool, silentLogger, { migrationsFolder: DEFAULT_MIGRATIONS_FOLDER });

  return {
    db: createDb(pool),
    pool,
    close: async () => {
      await pool.end();
      await admin.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
      await admin.end();
    },
  };
}
