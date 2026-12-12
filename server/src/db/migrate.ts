import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type pg from 'pg';
import type { Logger } from '../logger.js';

/** Arbitrary constant shared by every Ripple instance so only one applies migrations at a time. */
export const MIGRATION_LOCK_KEY = 413_029;

/** server/drizzle - two levels up from both src/db and dist/db. */
export const DEFAULT_MIGRATIONS_FOLDER = resolve(dirname(fileURLToPath(import.meta.url)), '../../drizzle');

export interface MigrationOptions {
  migrationsFolder?: string;
  /** Schema holding Drizzle's bookkeeping table; tests use an isolated one. */
  migrationsSchema?: string;
}

/**
 * Applies pending SQL migrations. A Postgres advisory lock makes this safe when several
 * replicas start at once; the others wait and then find nothing left to apply.
 * Returns false when the project has no migrations yet.
 */
export async function runMigrations(pool: pg.Pool, logger: Logger, options: MigrationOptions = {}): Promise<boolean> {
  const migrationsFolder = options.migrationsFolder ?? DEFAULT_MIGRATIONS_FOLDER;
  if (!existsSync(join(migrationsFolder, 'meta', '_journal.json'))) {
    logger.info('no database migrations defined yet');
    return false;
  }

  const client = await pool.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);
    try {
      await migrate(drizzle(client), {
        migrationsFolder,
        ...(options.migrationsSchema ? { migrationsSchema: options.migrationsSchema } : {}),
      });
    } finally {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]);
    }
  } finally {
    client.release();
  }
  logger.info('database migrations are up to date');
  return true;
}
