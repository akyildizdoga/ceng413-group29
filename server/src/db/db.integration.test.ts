import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { silentLogger, testDatabaseUrl } from '../test/helpers.js';
import { runMigrations } from './migrate.js';
import { checkDatabase, createPool } from './pool.js';

// Runs only when TEST_DATABASE_URL points at a disposable database (CI service or local compose).
// Every object is created in a random schema that is dropped afterwards.
describe.skipIf(!testDatabaseUrl)('database integration', () => {
  const schema = `ripple_it_${randomBytes(4).toString('hex')}`;
  let pool: pg.Pool;
  let folder: string;

  beforeAll(() => {
    pool = createPool(testDatabaseUrl!, 4, silentLogger);
    folder = mkdtempSync(join(tmpdir(), 'ripple-migrations-'));
    mkdirSync(join(folder, 'meta'));
    writeFileSync(
      join(folder, 'meta', '_journal.json'),
      JSON.stringify({
        version: '7',
        dialect: 'postgresql',
        entries: [{ idx: 0, version: '7', when: 1765500000000, tag: '0000_probe', breakpoints: true }],
      }),
    );
    writeFileSync(
      join(folder, '0000_probe.sql'),
      `CREATE SCHEMA IF NOT EXISTS "${schema}";\n--> statement-breakpoint\nCREATE TABLE "${schema}"."probe" ("id" integer PRIMARY KEY);`,
    );
  });

  afterAll(async () => {
    await pool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await pool.end();
    rmSync(folder, { recursive: true, force: true });
  });

  it('checkDatabase reports a reachable database', async () => {
    expect(await checkDatabase(pool)).toBe(true);
  });

  it('applies migrations once even when instances start concurrently', async () => {
    const results = await Promise.all([
      runMigrations(pool, silentLogger, { migrationsFolder: folder, migrationsSchema: schema }),
      runMigrations(pool, silentLogger, { migrationsFolder: folder, migrationsSchema: schema }),
    ]);
    expect(results).toEqual([true, true]);

    const table = await pool.query(`SELECT to_regclass('"${schema}"."probe"') AS name`);
    expect(table.rows[0].name).not.toBeNull();
    const applied = await pool.query(`SELECT count(*)::int AS n FROM "${schema}"."__drizzle_migrations"`);
    expect(applied.rows[0].n).toBe(1);
  });

  it('is a no-op when nothing is pending', async () => {
    await runMigrations(pool, silentLogger, { migrationsFolder: folder, migrationsSchema: schema });
    const applied = await pool.query(`SELECT count(*)::int AS n FROM "${schema}"."__drizzle_migrations"`);
    expect(applied.rows[0].n).toBe(1);
  });
});

describe('runMigrations without migrations', () => {
  it('returns false and does not connect when no journal exists', async () => {
    const empty = mkdtempSync(join(tmpdir(), 'ripple-empty-'));
    try {
      const fakePool = { connect: () => Promise.reject(new Error('should not connect')) } as unknown as pg.Pool;
      expect(await runMigrations(fakePool, silentLogger, { migrationsFolder: empty })).toBe(false);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });
});
