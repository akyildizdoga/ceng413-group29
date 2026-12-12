import pg from 'pg';
import type { Logger } from '../logger.js';

const READINESS_TIMEOUT_MS = 800; // VibeHub probes time out after 1 s

/**
 * One connection pool per process, always built from DATABASE_URL (the stable service DNS name).
 * pg resolves the host on every new connection and drops broken clients, so the app reconnects
 * after a Postgres restart without caching an IP (VibeHub platform rule 5).
 */
export function createPool(databaseUrl: string, max: number, logger: Logger): pg.Pool {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });
  // An idle client losing its connection (e.g. Postgres restarted) must not crash the process.
  pool.on('error', (err) => logger.warn({ err: err.message }, 'idle database client error; it will be replaced'));
  return pool;
}

/** True when the database answers a trivial query within the readiness budget. */
export async function checkDatabase(pool: pg.Pool): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), READINESS_TIMEOUT_MS);
  });
  const query = pool.query('SELECT 1').then(
    () => true,
    () => false,
  );
  try {
    return await Promise.race([query, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
