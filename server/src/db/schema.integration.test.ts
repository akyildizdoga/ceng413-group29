import { randomBytes } from 'node:crypto';
import {
  deriveRequirementStatus,
  deriveRunOutcome,
  deriveSprintProgress,
  deriveTestStatus,
  type RunForStatus,
  type RunState,
  type StepOutcome,
  type StepText,
} from '@ripple/shared';
import type pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { silentLogger, testDatabaseUrl } from '../test/helpers.js';
import { DEFAULT_MIGRATIONS_FOLDER, runMigrations } from './migrate.js';
import { createPool } from './pool.js';

// Applies the real migrations (server/drizzle) to a throw-away database and checks the rules the
// database itself enforces (docs/DATA_MODEL.md). Runs only when TEST_DATABASE_URL is set; the
// database is created on that server and dropped afterwards, so nothing else is touched.

const EXPECTED_TABLES = [
  'acceptance_criteria',
  'epics',
  'projects',
  'requirement_tests',
  'requirements',
  'sprint_requirements',
  'sprints',
  'step_results',
  'test_cases',
  'test_run_requirements',
  'test_runs',
  'test_steps',
];

/** Postgres error codes used below. */
const FK_VIOLATION = '23503';
const UNIQUE_VIOLATION = '23505';
const CHECK_VIOLATION = '23514';

describe.skipIf(!testDatabaseUrl)('data model (migrations on a fresh database)', () => {
  const dbName = `ripple_it_${randomBytes(4).toString('hex')}`;
  let admin: pg.Pool;
  let pool: pg.Pool;

  const q = async <T extends pg.QueryResultRow = Record<string, unknown>>(text: string, params: unknown[] = []) =>
    (await pool.query<T>(text, params)).rows;
  const one = async (text: string, params: unknown[] = []) => (await q<{ id: string }>(text, params))[0]!;
  const expectCode = (promise: Promise<unknown>, code: string) => expect(promise).rejects.toMatchObject({ code });

  // Small builders: every test makes its own rows, so tests do not depend on each other.
  let keySeq = 0;
  const project = async () => {
    keySeq += 1;
    return one(`INSERT INTO projects (key, name) VALUES ($1, 'Project') RETURNING id`, [`P${keySeq}`]);
  };
  const epic = (projectId: string, position = 1) =>
    one(`INSERT INTO epics (project_id, key, title, position) VALUES ($1, $2, 'Epic', $3) RETURNING id`, [
      projectId,
      `EP-${position}`,
      position,
    ]);
  const requirement = (projectId: string, epicId: string, key = 'REQ-1') =>
    one(`INSERT INTO requirements (project_id, epic_id, key, title) VALUES ($1, $2, $3, 'Req') RETURNING id`, [
      projectId,
      epicId,
      key,
    ]);
  const testCase = (projectId: string, key = 'TC-1') =>
    one(`INSERT INTO test_cases (project_id, key, title) VALUES ($1, $2, 'Test') RETURNING id`, [projectId, key]);
  const step = (testCaseId: string, position: number) =>
    one(
      `INSERT INTO test_steps (test_case_id, position, action, expected_result) VALUES ($1, $2, $3, 'ok') RETURNING id`,
      [testCaseId, position, `action ${position}`],
    );
  const sprint = (projectId: string, state = 'planned') =>
    one(
      `INSERT INTO sprints (project_id, name, start_date, end_date, state, started_at)
       VALUES ($1, 'Sprint', '2026-12-01', '2026-12-14', $2::sprint_state,
               CASE WHEN $2 = 'planned' THEN NULL ELSE now() END) RETURNING id`,
      [projectId, state],
    );
  const run = (projectId: string, testCaseId: string, startedAt = new Date().toISOString()) =>
    one(
      `INSERT INTO test_runs (project_id, test_case_id, executed_by, started_at) VALUES ($1, $2, 'Tester', $3)
       RETURNING id`,
      [projectId, testCaseId, startedAt],
    );

  beforeAll(async () => {
    admin = createPool(testDatabaseUrl!, 1, silentLogger);
    await admin.query(`CREATE DATABASE "${dbName}"`);
    const url = new URL(testDatabaseUrl!);
    url.pathname = `/${dbName}`;
    pool = createPool(url.toString(), 4, silentLogger);
    await runMigrations(pool, silentLogger, { migrationsFolder: DEFAULT_MIGRATIONS_FOLDER });
  });

  afterAll(async () => {
    await pool?.end();
    await admin?.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
    await admin?.end();
  });

  describe('migrations', () => {
    it('creates every table', async () => {
      const rows = await q<{ table_name: string }>(
        `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`,
      );
      expect(rows.map((r) => r.table_name)).toEqual(EXPECTED_TABLES);
    });

    it('is a no-op when run again', async () => {
      const before = await q<{ n: number }>(`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations`);
      await runMigrations(pool, silentLogger, { migrationsFolder: DEFAULT_MIGRATIONS_FOLDER });
      const after = await q<{ n: number }>(`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations`);
      expect(after[0]!.n).toBe(before[0]!.n);
    });
  });

  describe('projects', () => {
    it.each([['ab'], ['A'], ['1AB'], ['ABCDEFGHIJK'], ['A-B']])('rejects key %j', async (key) => {
      await expectCode(pool.query(`INSERT INTO projects (key, name) VALUES ($1, 'x')`, [key]), CHECK_VIOLATION);
    });

    it('rejects a duplicate key and a blank name', async () => {
      await pool.query(`INSERT INTO projects (key, name) VALUES ('DUPKEY', 'x')`);
      await expectCode(pool.query(`INSERT INTO projects (key, name) VALUES ('DUPKEY', 'y')`), UNIQUE_VIOLATION);
      await expectCode(pool.query(`INSERT INTO projects (key, name) VALUES ('BLANK', '   ')`), CHECK_VIOLATION);
    });

    it('cannot be deleted while it has epics (archive instead)', async () => {
      const p = await project();
      await epic(p.id);
      await expectCode(pool.query(`DELETE FROM projects WHERE id = $1`, [p.id]), FK_VIOLATION);
    });
  });

  describe('same-project references', () => {
    it('rejects a requirement under an epic of another project', async () => {
      const a = await project();
      const b = await project();
      const epicOfB = await epic(b.id);
      await expectCode(requirement(a.id, epicOfB.id), FK_VIOLATION);
    });

    it('rejects a requirement-test link across projects', async () => {
      const a = await project();
      const b = await project();
      const req = await requirement(a.id, (await epic(a.id)).id);
      const tc = await testCase(b.id);
      await expectCode(
        pool.query(`INSERT INTO requirement_tests (project_id, requirement_id, test_case_id) VALUES ($1, $2, $3)`, [
          a.id,
          req.id,
          tc.id,
        ]),
        FK_VIOLATION,
      );
    });

    it('rejects a run tagged with a sprint of another project', async () => {
      const a = await project();
      const b = await project();
      const tc = await testCase(a.id);
      const sprintOfB = await sprint(b.id, 'active');
      await expectCode(
        pool.query(
          `INSERT INTO test_runs (project_id, test_case_id, sprint_id, executed_by) VALUES ($1, $2, $3, 'T')`,
          [a.id, tc.id, sprintOfB.id],
        ),
        FK_VIOLATION,
      );
    });
  });

  describe('sprints', () => {
    it('allows only one active sprint per project', async () => {
      const a = await project();
      const b = await project();
      await sprint(a.id, 'active');
      await expectCode(sprint(a.id, 'active'), UNIQUE_VIOLATION);
      // Other projects and non-active sprints are unaffected.
      await expect(sprint(b.id, 'active')).resolves.toBeDefined();
      await expect(sprint(a.id, 'planned')).resolves.toBeDefined();
    });

    describe('a requirement is in at most one non-completed sprint (E12)', () => {
      const addToSprint = (projectId: string, sprintId: string, requirementId: string) =>
        pool.query(`INSERT INTO sprint_requirements (project_id, sprint_id, requirement_id) VALUES ($1, $2, $3)`, [
          projectId,
          sprintId,
          requirementId,
        ]);
      const complete = (sprintId: string) =>
        pool.query(`UPDATE sprints SET state = 'completed', completed_at = now() WHERE id = $1`, [sprintId]);

      it('rejects a second Planned or Active sprint for the same requirement', async () => {
        const p = await project();
        const req = await requirement(p.id, (await epic(p.id)).id);
        const active = await sprint(p.id, 'active');
        const planned = await sprint(p.id, 'planned');
        await addToSprint(p.id, active.id, req.id);
        await expectCode(addToSprint(p.id, planned.id, req.id), UNIQUE_VIOLATION);
      });

      it('allows the next sprint once the earlier one is completed, and keeps the old membership', async () => {
        const p = await project();
        const req = await requirement(p.id, (await epic(p.id)).id);
        const first = await sprint(p.id, 'active');
        await addToSprint(p.id, first.id, req.id);
        await complete(first.id);
        // Postgres copied the new state into the membership row (ON UPDATE CASCADE).
        const rows = await q<{ sprint_completed: boolean }>(
          `SELECT sprint_completed FROM sprint_requirements WHERE sprint_id = $1`,
          [first.id],
        );
        expect(rows).toEqual([{ sprint_completed: true }]);

        const next = await sprint(p.id, 'planned');
        await expect(addToSprint(p.id, next.id, req.id)).resolves.toBeDefined();
        const memberships = await q<{ n: number }>(
          `SELECT count(*)::int AS n FROM sprint_requirements WHERE requirement_id = $1`,
          [req.id],
        );
        expect(memberships[0]!.n).toBe(2);
      });

      it('rejects adding a requirement to a Completed sprint', async () => {
        const p = await project();
        const req = await requirement(p.id, (await epic(p.id)).id);
        const done = await sprint(p.id, 'active');
        await complete(done.id);
        await expectCode(addToSprint(p.id, done.id, req.id), FK_VIOLATION);
      });

      it('does not let a membership row claim a different sprint state', async () => {
        const p = await project();
        const req = await requirement(p.id, (await epic(p.id)).id);
        const open = await sprint(p.id, 'planned');
        await expectCode(
          pool.query(
            `INSERT INTO sprint_requirements (project_id, sprint_id, requirement_id, sprint_completed)
             VALUES ($1, $2, $3, true)`,
            [p.id, open.id, req.id],
          ),
          FK_VIOLATION,
        );
      });
    });

    it('rejects an end date before the start date', async () => {
      const p = await project();
      await expectCode(
        pool.query(
          `INSERT INTO sprints (project_id, name, start_date, end_date) VALUES ($1, 'S', '2026-12-10', '2026-12-09')`,
          [p.id],
        ),
        CHECK_VIOLATION,
      );
    });

    it.each([
      ['planned', 'now()', 'NULL'],
      ['active', 'NULL', 'NULL'],
      ['active', 'now()', 'now()'],
      ['completed', 'now()', 'NULL'],
    ])('rejects state %s with started_at=%s, completed_at=%s', async (state, startedAt, completedAt) => {
      const p = await project();
      await expectCode(
        pool.query(
          `INSERT INTO sprints (project_id, name, start_date, end_date, state, started_at, completed_at)
           VALUES ($1, 'S', '2026-12-01', '2026-12-02', $2::sprint_state, ${startedAt}, ${completedAt})`,
          [p.id, state],
        ),
        CHECK_VIOLATION,
      );
    });
  });

  describe('ordering', () => {
    it('rejects duplicate step positions and supports the two-phase reorder', async () => {
      const p = await project();
      const tc = await testCase(p.id);
      const s1 = await step(tc.id, 1);
      const s2 = await step(tc.id, 2);
      await expectCode(step(tc.id, 2), UNIQUE_VIOLATION);

      // Swap: move to negative temporary positions first, then to the final ones (one transaction).
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(`UPDATE test_steps SET position = -position WHERE test_case_id = $1`, [tc.id]);
        await client.query(`UPDATE test_steps SET position = 1 WHERE id = $1`, [s2.id]);
        await client.query(`UPDATE test_steps SET position = 2 WHERE id = $1`, [s1.id]);
        await client.query('COMMIT');
      } finally {
        client.release();
      }
      const rows = await q<{ id: string }>(`SELECT id FROM test_steps WHERE test_case_id = $1 ORDER BY position`, [
        tc.id,
      ]);
      expect(rows.map((r) => r.id)).toEqual([s2.id, s1.id]);
    });
  });

  describe('runs and step results', () => {
    it('requires finished_at exactly when the run is no longer in progress', async () => {
      const p = await project();
      const tc = await testCase(p.id);
      const r = await run(p.id, tc.id);
      await expectCode(pool.query(`UPDATE test_runs SET state = 'completed' WHERE id = $1`, [r.id]), CHECK_VIOLATION);
      await expect(
        pool.query(`UPDATE test_runs SET state = 'completed', finished_at = started_at WHERE id = $1`, [r.id]),
      ).resolves.toBeDefined();
    });

    it('requires an actual result for a failed step, and outcome/by/at together', async () => {
      const p = await project();
      const tc = await testCase(p.id);
      const s = await step(tc.id, 1);
      const r = await run(p.id, tc.id);
      const result = await one(
        `INSERT INTO step_results (run_id, step_id, position, action_snapshot, expected_snapshot)
         VALUES ($1, $2, 1, 'a', 'e') RETURNING id`,
        [r.id, s.id],
      );
      const record = (outcome: string, actual: string, by: string | null) =>
        pool.query(
          `UPDATE step_results SET outcome = $2::step_outcome, actual_result = $3, recorded_by = $4, recorded_at = now()
           WHERE id = $1`,
          [result.id, outcome, actual, by],
        );
      await expectCode(record('failed', '  ', 'Tester'), CHECK_VIOLATION);
      await expectCode(record('passed', '', null), CHECK_VIOLATION);
      await expect(record('failed', 'Error 500 shown', 'Tester')).resolves.toBeDefined();
      await expect(record('passed', '', 'Tester')).resolves.toBeDefined();
    });

    it('keeps the step text snapshot after the step is deleted', async () => {
      const p = await project();
      const tc = await testCase(p.id);
      const s = await step(tc.id, 1);
      const r = await run(p.id, tc.id);
      await pool.query(
        `INSERT INTO step_results (run_id, step_id, position, action_snapshot, expected_snapshot)
         VALUES ($1, $2, 1, 'Open login page', 'Form shown')`,
        [r.id, s.id],
      );
      await pool.query(`DELETE FROM test_steps WHERE id = $1`, [s.id]);
      const rows = await q<{ step_id: string | null; action_snapshot: string }>(
        `SELECT step_id, action_snapshot FROM step_results WHERE run_id = $1`,
        [r.id],
      );
      expect(rows).toEqual([{ step_id: null, action_snapshot: 'Open login page' }]);
    });

    it('cannot delete a test case that has runs (archive instead)', async () => {
      const p = await project();
      const tc = await testCase(p.id);
      await run(p.id, tc.id);
      await expectCode(pool.query(`DELETE FROM test_cases WHERE id = $1`, [tc.id]), FK_VIOLATION);
    });

    it('keeps the run-time requirement links after the live link is removed', async () => {
      const p = await project();
      const req = await requirement(p.id, (await epic(p.id)).id);
      const tc = await testCase(p.id);
      await pool.query(`INSERT INTO requirement_tests (project_id, requirement_id, test_case_id) VALUES ($1, $2, $3)`, [
        p.id,
        req.id,
        tc.id,
      ]);
      const r = await run(p.id, tc.id);
      // What the run service does at start: copy the current links.
      await pool.query(
        `INSERT INTO test_run_requirements (project_id, run_id, requirement_id)
         SELECT project_id, $1, requirement_id FROM requirement_tests WHERE test_case_id = $2`,
        [r.id, tc.id],
      );
      await pool.query(`DELETE FROM requirement_tests WHERE requirement_id = $1 AND test_case_id = $2`, [
        req.id,
        tc.id,
      ]);

      const history = await q<{ run_id: string }>(
        `SELECT run_id FROM test_run_requirements WHERE requirement_id = $1`,
        [req.id],
      );
      expect(history).toEqual([{ run_id: r.id }]);
      // And the requirement with history cannot be deleted.
      await expectCode(pool.query(`DELETE FROM requirements WHERE id = $1`, [req.id]), FK_VIOLATION);
    });
  });

  it('traces epic -> requirement -> tests -> steps -> results and derives the statuses', async () => {
    const p = await project();
    const req = await requirement(p.id, (await epic(p.id)).id);
    const login = await testCase(p.id, 'TC-1');
    const logout = await testCase(p.id, 'TC-2');
    for (const tc of [login, logout]) {
      await step(tc.id, 1);
      await step(tc.id, 2);
      await pool.query(`INSERT INTO requirement_tests (project_id, requirement_id, test_case_id) VALUES ($1, $2, $3)`, [
        p.id,
        req.id,
        tc.id,
      ]);
    }
    const active = await sprint(p.id, 'active');
    await pool.query(`INSERT INTO sprint_requirements (project_id, sprint_id, requirement_id) VALUES ($1, $2, $3)`, [
      p.id,
      active.id,
      req.id,
    ]);

    const execute = async (tcId: string, startedAt: string, outcomes: StepOutcome[], state: RunState) => {
      const r = await run(p.id, tcId, startedAt);
      // What the run service does at start: snapshot the current steps and requirement links.
      await pool.query(
        `INSERT INTO step_results (run_id, step_id, position, action_snapshot, expected_snapshot)
         SELECT $1, id, position, action, expected_result FROM test_steps WHERE test_case_id = $2`,
        [r.id, tcId],
      );
      await pool.query(
        `INSERT INTO test_run_requirements (project_id, run_id, requirement_id)
         SELECT project_id, $1, requirement_id FROM requirement_tests WHERE test_case_id = $2`,
        [r.id, tcId],
      );
      for (const [i, outcome] of outcomes.entries()) {
        await pool.query(
          `UPDATE step_results SET outcome = $3::step_outcome, actual_result = $4, recorded_by = 'Tester',
                                   recorded_at = now()
           WHERE run_id = $1 AND position = $2`,
          [r.id, i + 1, outcome, outcome === 'failed' ? 'wrong' : ''],
        );
      }
      if (state !== 'in_progress') {
        await pool.query(`UPDATE test_runs SET state = $2::run_state, finished_at = started_at WHERE id = $1`, [
          r.id,
          state,
        ]);
      }
    };
    // login: failed first, then passed (latest wins). logout: one passed run, then a newer aborted run (ignored).
    await execute(login.id, '2026-12-10T09:00:00Z', ['passed', 'failed'], 'completed');
    await execute(login.id, '2026-12-11T09:00:00Z', ['passed', 'passed'], 'completed');
    await execute(logout.id, '2026-12-10T10:00:00Z', ['passed', 'passed'], 'completed');
    await execute(logout.id, '2026-12-12T10:00:00Z', ['passed'], 'aborted');

    // The board query in miniature: requirement -> linked tests -> runs -> step snapshots and outcomes,
    // plus each test's current steps (E6).
    const deriveAll = async () => {
      const rows = await q<{
        test_case_id: string;
        state: RunState;
        started_at: Date;
        outcomes: (StepOutcome | null)[];
        steps: StepText[];
      }>(
        `SELECT rt.test_case_id, tr.state, tr.started_at,
                array_agg(sr.outcome::text ORDER BY sr.position) AS outcomes,
                json_agg(json_build_object('action', sr.action_snapshot, 'expectedResult', sr.expected_snapshot)
                         ORDER BY sr.position) AS steps
         FROM sprint_requirements sp
         JOIN requirement_tests rt ON rt.requirement_id = sp.requirement_id
         JOIN test_runs tr ON tr.test_case_id = rt.test_case_id
         JOIN step_results sr ON sr.run_id = tr.id
         WHERE sp.sprint_id = $1
         GROUP BY rt.test_case_id, tr.id`,
        [active.id],
      );
      const current = await q<{ test_case_id: string; steps: StepText[] }>(
        `SELECT test_case_id,
                json_agg(json_build_object('action', action, 'expectedResult', expected_result) ORDER BY position) AS steps
         FROM test_steps WHERE test_case_id = ANY($1) GROUP BY test_case_id`,
        [[login.id, logout.id]],
      );
      const runsByTest = new Map<string, RunForStatus[]>();
      for (const row of rows) {
        const list = runsByTest.get(row.test_case_id) ?? [];
        list.push({ startedAt: row.started_at, outcome: deriveRunOutcome(row.state, row.outcomes), steps: row.steps });
        runsByTest.set(row.test_case_id, list);
      }
      const stepsByTest = new Map(current.map((c) => [c.test_case_id, c.steps]));
      const tests = [login.id, logout.id].map((id) =>
        deriveTestStatus(runsByTest.get(id) ?? [], stepsByTest.get(id) ?? []),
      );
      const requirementStatus = deriveRequirementStatus(tests);
      return { tests, requirementStatus, sprint: deriveSprintProgress([requirementStatus]) };
    };

    const before = await deriveAll();
    expect(before.tests).toEqual(['passed', 'passed']);
    expect(before.requirementStatus).toBe('verified');
    expect(before.sprint).toMatchObject({ verifiedPercent: 100, health: 'all_verified' });

    // E6: a new step on the passed login test was never run -> Not Run, requirement Waiting, sprint In Progress.
    const historyCount = async () =>
      (
        await q<{ results: number; links: number }>(
          `SELECT (SELECT count(*)::int FROM step_results) AS results,
                  (SELECT count(*)::int FROM test_run_requirements) AS links`,
        )
      )[0]!;
    const historyBefore = await historyCount();
    const added = await step(login.id, 3);

    const after = await deriveAll();
    expect(after.tests).toEqual(['not_run', 'passed']);
    expect(after.requirementStatus).toBe('waiting');
    expect(after.sprint).toMatchObject({ verifiedPercent: 0, health: 'in_progress' });
    // History is untouched: same step results and run-time requirement links as before the edit.
    expect(await historyCount()).toEqual(historyBefore);

    // Removing the new step again makes the steps match the last run, so its result counts again.
    await pool.query(`DELETE FROM test_steps WHERE id = $1`, [added.id]);
    expect((await deriveAll()).requirementStatus).toBe('verified');
  });
});
