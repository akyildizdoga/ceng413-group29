import { randomBytes } from 'node:crypto';
import type { RequirementStatus, RunState, StepOutcome, TestStatus } from '@ripple/shared';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_MIGRATIONS_FOLDER, runMigrations } from '../../db/migrate.js';
import { createPool } from '../../db/pool.js';
import { silentLogger, testDatabaseUrl } from '../../test/helpers.js';
import { computeRequirementStatuses, computeTestStatuses } from './status.repository.js';

// The status queries against a real, migrated, throw-away database (FR-20, FR-21).
// Runs only when TEST_DATABASE_URL is set; the database is created and dropped here.
//
// DRAFT: the setup and the small SQL builders below follow server/src/db/schema.integration.test.ts.
// When the integration scaffold (A1: createTestDatabase + fixtures) is on main, switch to it and
// delete the local copies, so every stream builds test data the same way.

const STEPS = ['open login page', 'submit valid password'];

describe.skipIf(!testDatabaseUrl)('status repository (real database)', () => {
  const dbName = `ripple_status_${randomBytes(4).toString('hex')}`;
  let admin: pg.Pool;
  let pool: pg.Pool;
  let db: NodePgDatabase;
  /** Number of SQL statements Drizzle sent; used to prove there is no N+1. */
  let queryCount = 0;

  beforeAll(async () => {
    admin = createPool(testDatabaseUrl!, 1, silentLogger);
    await admin.query(`CREATE DATABASE "${dbName}"`);
    const url = new URL(testDatabaseUrl!);
    url.pathname = `/${dbName}`;
    pool = createPool(url.toString(), 4, silentLogger);
    await runMigrations(pool, silentLogger, { migrationsFolder: DEFAULT_MIGRATIONS_FOLDER });
    db = drizzle(pool, { logger: { logQuery: () => void (queryCount += 1) } });
  });

  afterAll(async () => {
    await pool?.end();
    await admin?.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
    await admin?.end();
  });

  // ---- Builders: every test makes its own project, so tests do not depend on each other. ----

  let seq = 0;
  const next = () => (seq += 1);
  const insertId = async (text: string, params: unknown[]) =>
    (await pool.query<{ id: string }>(text, params)).rows[0]!.id;

  const project = () =>
    insertId(`INSERT INTO projects (key, name) VALUES ($1, 'Project') RETURNING id`, [`S${next()}`]);

  const newRequirement = async (projectId: string) => {
    const n = next();
    const epicId = await insertId(
      `INSERT INTO epics (project_id, key, title, position) VALUES ($1, $2, 'Epic', $3) RETURNING id`,
      [projectId, `EP-${n}`, n],
    );
    return insertId(
      `INSERT INTO requirements (project_id, epic_id, key, title) VALUES ($1, $2, $3, 'Req') RETURNING id`,
      [projectId, epicId, `REQ-${n}`],
    );
  };

  /** A test case with the given current steps (expected result = action + " ok"). */
  const testCase = async (projectId: string, steps: readonly string[] = STEPS, archived = false) => {
    const id = await insertId(
      `INSERT INTO test_cases (project_id, key, title, archived_at)
       VALUES ($1, $2, 'Test', CASE WHEN $3::boolean THEN now() END) RETURNING id`,
      [projectId, `TC-${next()}`, archived],
    );
    for (const [position, action] of steps.entries()) {
      await pool.query(
        `INSERT INTO test_steps (test_case_id, position, action, expected_result) VALUES ($1, $2, $3, $4)`,
        [id, position, action, `${action} ok`],
      );
    }
    return id;
  };

  const link = (projectId: string, requirementId: string, testCaseId: string) =>
    pool.query(`INSERT INTO requirement_tests (project_id, requirement_id, test_case_id) VALUES ($1, $2, $3)`, [
      projectId,
      requirementId,
      testCaseId,
    ]);

  interface RunSpec {
    state: RunState;
    /** Minutes after a fixed time; only the order matters. */
    startedMinute: number;
    /** One entry per snapshot step; null = not recorded yet. */
    outcomes: readonly (StepOutcome | null)[];
  }

  /** A run with a step snapshot of STEPS. Step results are inserted in REVERSE position order on purpose. */
  const run = async (projectId: string, testCaseId: string, spec: RunSpec) => {
    const startedAt = new Date(Date.UTC(2026, 11, 17, 10, spec.startedMinute));
    const finishedAt = spec.state === 'in_progress' ? null : new Date(startedAt.getTime() + 60_000);
    const runId = await insertId(
      `INSERT INTO test_runs (project_id, test_case_id, state, executed_by, started_at, finished_at)
       VALUES ($1, $2, $3, 'Tester', $4, $5) RETURNING id`,
      [projectId, testCaseId, spec.state, startedAt, finishedAt],
    );
    for (const [position, action] of [...STEPS.entries()].reverse()) {
      const outcome = spec.outcomes[position] ?? null;
      await pool.query(
        `INSERT INTO step_results
           (run_id, position, action_snapshot, expected_snapshot, outcome, actual_result, recorded_by, recorded_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          runId,
          position,
          action,
          `${action} ok`,
          outcome,
          outcome === 'failed' ? 'error page shown' : '',
          outcome ? 'Tester' : null,
          outcome ? startedAt : null,
        ],
      );
    }
  };

  const passed: RunSpec = { state: 'completed', startedMinute: 0, outcomes: ['passed', 'passed'] };

  /** Counts the SQL statements one call sends. */
  async function counted<T>(call: () => Promise<T>): Promise<{ result: T; queries: number }> {
    queryCount = 0;
    const result = await call();
    return { result, queries: queryCount };
  }

  // ---- Tests ----------------------------------------------------------------------------------

  it.each<{ name: string; runs: RunSpec[]; steps?: string[]; test: TestStatus; requirement: RequirementStatus }>([
    { name: 'no runs', runs: [], test: 'not_run', requirement: 'waiting' },
    { name: 'passed run', runs: [passed], test: 'passed', requirement: 'verified' },
    {
      name: 'failed step',
      runs: [{ state: 'completed', startedMinute: 0, outcomes: ['passed', 'failed'] }],
      test: 'failed',
      requirement: 'failed',
    },
    {
      name: 'newer aborted run ignored (E5)',
      runs: [passed, { state: 'aborted', startedMinute: 5, outcomes: ['failed', null] }],
      test: 'passed',
      requirement: 'verified',
    },
    {
      name: 're-run in progress after a pass (E4, Q10)',
      runs: [passed, { state: 'in_progress', startedMinute: 5, outcomes: [null, null] }],
      test: 'in_progress',
      requirement: 'waiting',
    },
    {
      name: 'step added after the pass (E6)',
      runs: [passed],
      steps: [...STEPS, 'log out'],
      test: 'not_run',
      requirement: 'waiting',
    },
  ])('$name -> test $test, requirement $requirement', async ({ runs, steps, test, requirement }) => {
    const p = await project();
    const tc = await testCase(p, steps);
    const req = await newRequirement(p);
    await link(p, req, tc);
    for (const spec of runs) await run(p, tc, spec);

    expect((await computeTestStatuses(db, [tc])).get(tc)).toBe(test);
    expect((await computeRequirementStatuses(db, [req])).get(req)).toBe(requirement);
  });

  it.each<{ name: string; tests: { archived: boolean; run: RunSpec }[]; expected: RequirementStatus }>([
    {
      name: 'only an archived (passed) test -> No Tests',
      tests: [{ archived: true, run: passed }],
      expected: 'no_tests',
    },
    {
      name: 'an archived failed test does not fail the requirement',
      tests: [
        { archived: true, run: { state: 'completed', startedMinute: 0, outcomes: ['failed', null] } },
        { archived: false, run: passed },
      ],
      expected: 'verified',
    },
  ])('archived tests are left out of requirement status (E10): $name', async ({ tests, expected }) => {
    const p = await project();
    const req = await newRequirement(p);
    for (const t of tests) {
      const tc = await testCase(p, STEPS, t.archived);
      await link(p, req, tc);
      await run(p, tc, t.run);
    }
    expect((await computeRequirementStatuses(db, [req])).get(req)).toBe(expected);
  });

  it('answers many ids in one call with a fixed number of queries (no N+1)', async () => {
    const p = await project();
    const tcPass = await testCase(p);
    const tcFail = await testCase(p);
    const tcNone = await testCase(p);
    await run(p, tcPass, passed);
    await run(p, tcFail, { state: 'completed', startedMinute: 0, outcomes: ['failed', null] });

    const reqVerified = await newRequirement(p);
    const reqFailed = await newRequirement(p);
    const reqNoTests = await newRequirement(p);
    await link(p, reqVerified, tcPass);
    await link(p, reqFailed, tcPass);
    await link(p, reqFailed, tcFail);

    const one = await counted(() => computeTestStatuses(db, [tcPass]));
    const many = await counted(() => computeTestStatuses(db, [tcPass, tcFail, tcNone, tcPass]));
    expect(Object.fromEntries(many.result)).toEqual({ [tcPass]: 'passed', [tcFail]: 'failed', [tcNone]: 'not_run' });
    expect(one.queries).toBe(3);
    expect(many.queries).toBe(3);

    const reqs = await counted(() => computeRequirementStatuses(db, [reqVerified, reqFailed, reqNoTests]));
    expect(Object.fromEntries(reqs.result)).toEqual({
      [reqVerified]: 'verified',
      [reqFailed]: 'failed',
      [reqNoTests]: 'no_tests',
    });
    expect(reqs.queries).toBe(4); // 1 for the links + 3 for the linked tests
  });

  it.each<{ name: string; call: () => Promise<Map<string, string>> }>([
    { name: 'empty test list', call: () => computeTestStatuses(db, []) },
    { name: 'empty requirement list', call: () => computeRequirementStatuses(db, []) },
  ])('sends no query for an $name', async ({ call }) => {
    const { result, queries } = await counted(call);
    expect(result.size).toBe(0);
    expect(queries).toBe(0);
  });

  it('unknown ids get a status too: Not Run / No Tests (1 query when nothing is linked)', async () => {
    const unknown = '00000000-0000-4000-8000-000000000000';
    expect((await computeTestStatuses(db, [unknown])).get(unknown)).toBe('not_run');
    const reqs = await counted(() => computeRequirementStatuses(db, [unknown]));
    expect(reqs.result.get(unknown)).toBe('no_tests');
    expect(reqs.queries).toBe(1);
  });

  it('also works inside a transaction', async () => {
    const p = await project();
    const tc = await testCase(p);
    await run(p, tc, passed);
    const statuses = await db.transaction((tx) => computeTestStatuses(tx, [tc]));
    expect(statuses.get(tc)).toBe('passed');
  });
});
