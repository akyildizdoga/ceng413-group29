import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import * as schema from './schema/index.js';

/** The Drizzle database every module receives (through AppDeps), with the full schema. */
export type Db = NodePgDatabase<typeof schema> & { $client: pg.Pool };

/**
 * The handle inside `db.transaction(async (tx) => ...)`. Helpers that lock rows or must run in the
 * caller's transaction (db/helpers.ts) take a Tx, so passing the plain Db is a type error.
 */
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** For read helpers that work both inside and outside a transaction. */
export type DbOrTx = Db | Tx;

/** One Drizzle instance per process, on the existing pool (DATABASE_URL, see pool.ts). */
export function createDb(pool: pg.Pool): Db {
  return drizzle(pool, { schema });
}
