import { apiErrorSchema, testRunDetailSchema, testRunSchema, type ApiErrorCode } from '@ripple/shared';
import { count, eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { reorderChildren } from '../../db/helpers.js';
import { requirementTests, testRuns, testSteps } from '../../db/schema/index.js';
import { createTestApp } from '../../test/app.js';
import { createTestDatabase, type TestDatabase } from '../../test/db.js';
import {
  insertEpic,
  insertLink,
  insertProject,
  insertRequirement,
  insertRun,
  insertSprint,
  insertTestCase,
  type StepInput,
} from '../../test/fixtures.js';
import { testDatabaseUrl } from '../../test/helpers.js';

// D2a-1: start a run (FR-18), read a run, list a test case's runs (FR-24), over HTTP on a real,
// migrated, throw-away database. Every response is parsed with the shared contract.

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const runList = z.array(testRunSchema);

describe.skipIf(!testDatabaseUrl)('runs API: start and read (real database)', () => {
  let testDb: TestDatabase;
  let app: Express;

  beforeAll(async () => {
    testDb = await createTestDatabase();
    app = createTestApp(testDb.db);
  });

  afterAll(async () => {
    await testDb?.close();
  });

  // ---- Helpers ---------------------------------------------------------------------------------

  /** A project with one test case; every test makes its own rows. */
  async function newTest(
    options: { steps?: number | StepInput[]; archivedTest?: boolean; archivedProject?: boolean } = {},
  ) {
    const project = await insertProject(testDb.db, { archived: options.archivedProject });
    const { testCase, steps } = await insertTestCase(testDb.db, project, {
      steps: options.steps,
      archived: options.archivedTest,
    });
    return { project, testCase, steps };
  }

  const start = (testCaseId: string, body: object = { executedBy: 'QA Tester' }) =>
    request(app).post(`/api/v1/test-cases/${testCaseId}/runs`).send(body);

  async function runCount(testCaseId: string): Promise<number> {
    const [row] = await testDb.db.select({ n: count() }).from(testRuns).where(eq(testRuns.testCaseId, testCaseId));
    return row!.n;
  }

  function expectError(res: request.Response, status: number, code: ApiErrorCode, message?: RegExp) {
    expect(res.status).toBe(status);
    const { error } = apiErrorSchema.parse(res.body);
    expect(error.code).toBe(code);
    if (message) expect(error.message).toMatch(message);
  }

  /** True if the promise is still pending after `ms` (it is waiting for a lock). */
  async function stillWaiting(promise: Promise<unknown>, ms = 300): Promise<boolean> {
    const timeout = new Promise<'waiting'>((resolve) => setTimeout(() => resolve('waiting'), ms));
    const settled = promise.then(
      () => 'done' as const,
      () => 'done' as const,
    );
    return (await Promise.race([settled, timeout])) === 'waiting';
  }

  // ---- POST /test-cases/:testCaseId/runs -------------------------------------------------------

  describe('POST /test-cases/:testCaseId/runs', () => {
    it('starts a run: copies the steps in position order and the current requirement links (FR-18, Q6)', async () => {
      const { project, testCase, steps } = await newTest({ steps: 3 });
      const epic = await insertEpic(testDb.db, project);
      const req1 = await insertRequirement(testDb.db, epic);
      const req2 = await insertRequirement(testDb.db, epic);
      await insertLink(testDb.db, req1, testCase);
      await insertLink(testDb.db, req2, testCase);
      // New order 3, 1, 2 (positions are rewritten 1..n): the copy must follow it.
      const [s1, s2, s3] = steps;
      await testDb.db.transaction((tx) => reorderChildren(tx, 'testSteps', testCase.id, [s3!.id, s1!.id, s2!.id]));

      const res = await start(testCase.id, { executedBy: '  QA Tester  ', notes: 'smoke test' });

      expect(res.status).toBe(201);
      const run = testRunDetailSchema.parse(res.body);
      expect(run).toMatchObject({
        projectId: project.id,
        testCaseId: testCase.id,
        sprintId: null,
        state: 'in_progress',
        outcome: 'in_progress',
        executedBy: 'QA Tester', // trimmed by the shared contract
        notes: 'smoke test',
        finishedAt: null,
      });
      expect(run.steps.map((s) => [s.position, s.stepId, s.actionSnapshot, s.expectedSnapshot, s.outcome])).toEqual([
        [1, s3!.id, s3!.action, s3!.expectedResult, null],
        [2, s1!.id, s1!.action, s1!.expectedResult, null],
        [3, s2!.id, s2!.action, s2!.expectedResult, null],
      ]);
      expect(run.requirementIds).toEqual([req1.id, req2.id].sort());
    });

    it("tags the run with the project's Active sprint (Q7)", async () => {
      const { project, testCase } = await newTest();
      const sprint = await insertSprint(testDb.db, project, { state: 'active' });
      const res = await start(testCase.id, { executedBy: 'QA Tester', sprintId: sprint.id });
      expect(res.status).toBe(201);
      expect(testRunDetailSchema.parse(res.body).sprintId).toBe(sprint.id);
    });

    it('keeps its copies when the test changes later: history is not rewritten (Q6)', async () => {
      const { project, testCase, steps } = await newTest();
      const requirement = await insertRequirement(testDb.db, await insertEpic(testDb.db, project));
      await insertLink(testDb.db, requirement, testCase);
      const started = testRunDetailSchema.parse((await start(testCase.id)).body);

      await testDb.db.update(testSteps).set({ action: 'Rewritten' }).where(eq(testSteps.id, steps[0]!.id));
      await testDb.db
        .insert(testSteps)
        .values({ testCaseId: testCase.id, position: 3, action: 'Added', expectedResult: 'Added ok' });
      await testDb.db.delete(requirementTests).where(eq(requirementTests.testCaseId, testCase.id));

      const res = await request(app).get(`/api/v1/runs/${started.id}`);
      const after = testRunDetailSchema.parse(res.body);
      expect(after.steps).toEqual(started.steps);
      expect(after.requirementIds).toEqual([requirement.id]);
    });

    it.each<{ name: string; body: object }>([
      { name: 'empty body (executedBy missing)', body: {} },
      { name: 'blank executedBy', body: { executedBy: '   ' } },
      { name: 'unknown field', body: { executedBy: 'QA Tester', extra: true } },
      { name: 'sprintId is not a UUID', body: { executedBy: 'QA Tester', sprintId: 'abc' } },
      { name: 'notes longer than 10 000 characters', body: { executedBy: 'QA Tester', notes: 'x'.repeat(10_001) } },
    ])('400 VALIDATION_ERROR: $name, and no run is created', async ({ body }) => {
      const { testCase } = await newTest();
      expectError(await start(testCase.id, body), 400, 'VALIDATION_ERROR');
      expect(await runCount(testCase.id)).toBe(0);
    });

    it('400 VALIDATION_ERROR when the test case id is not a UUID', async () => {
      expectError(await start('not-a-uuid'), 400, 'VALIDATION_ERROR');
    });

    it.each<{
      name: string;
      arrange: () => Promise<{ testCaseId: string; body?: object }>;
      status: number;
      code: ApiErrorCode;
      message: RegExp;
    }>([
      {
        name: 'unknown test case',
        arrange: async () => ({ testCaseId: UNKNOWN_ID }),
        status: 404,
        code: 'NOT_FOUND',
        message: /Test case not found/,
      },
      {
        name: 'test case without steps (E2)',
        arrange: async () => ({ testCaseId: (await newTest({ steps: 0 })).testCase.id }),
        status: 422,
        code: 'RULE_VIOLATION',
        message: /without steps/,
      },
      {
        name: 'archived test case (Q17)',
        arrange: async () => ({ testCaseId: (await newTest({ archivedTest: true })).testCase.id }),
        status: 422,
        code: 'RULE_VIOLATION',
        message: /Test case is archived/,
      },
      {
        name: 'archived project (E17)',
        arrange: async () => ({ testCaseId: (await newTest({ archivedProject: true })).testCase.id }),
        status: 422,
        code: 'RULE_VIOLATION',
        message: /Project is archived/,
      },
      ...(['planned', 'completed'] as const).map((state) => ({
        name: `${state} sprint (Q7)`,
        arrange: async () => {
          const { project, testCase } = await newTest();
          const sprint = await insertSprint(testDb.db, project, { state });
          return { testCaseId: testCase.id, body: { executedBy: 'QA Tester', sprintId: sprint.id } };
        },
        status: 422,
        code: 'RULE_VIOLATION' as const,
        message: /Active sprint/,
      })),
      {
        name: "another project's Active sprint (cross-project, Q7)",
        arrange: async () => {
          const { testCase } = await newTest();
          const other = await insertSprint(testDb.db, await insertProject(testDb.db), { state: 'active' });
          return { testCaseId: testCase.id, body: { executedBy: 'QA Tester', sprintId: other.id } };
        },
        status: 422,
        code: 'RULE_VIOLATION',
        message: /Active sprint/,
      },
      {
        name: 'unknown sprint',
        arrange: async () => ({
          testCaseId: (await newTest()).testCase.id,
          body: { executedBy: 'QA Tester', sprintId: UNKNOWN_ID },
        }),
        status: 422,
        code: 'RULE_VIOLATION',
        message: /Active sprint/,
      },
    ])('$status $code: $name, and no run is created', async ({ arrange, status, code, message }) => {
      const { testCaseId, body } = await arrange();
      expectError(await start(testCaseId, body), status, code, message);
      expect(await runCount(testCaseId)).toBe(0);
    });

    // Order of checks: body -> test case exists -> project archived -> test archived -> sprint -> steps.
    it.each<{ name: string; arrange: () => Promise<{ testCaseId: string; body?: object }>; message: RegExp }>([
      {
        name: 'archived project AND archived test -> the project is reported',
        arrange: async () => ({
          testCaseId: (await newTest({ archivedProject: true, archivedTest: true })).testCase.id,
        }),
        message: /Project is archived/,
      },
      {
        name: 'archived project AND no steps -> the project is reported',
        arrange: async () => ({ testCaseId: (await newTest({ archivedProject: true, steps: 0 })).testCase.id }),
        message: /Project is archived/,
      },
      {
        name: 'archived test AND Planned sprint -> the test is reported',
        arrange: async () => {
          const { project, testCase } = await newTest({ archivedTest: true });
          const sprint = await insertSprint(testDb.db, project, { state: 'planned' });
          return { testCaseId: testCase.id, body: { executedBy: 'QA Tester', sprintId: sprint.id } };
        },
        message: /Test case is archived/,
      },
      {
        name: 'Planned sprint AND no steps -> the sprint is reported',
        arrange: async () => {
          const { project, testCase } = await newTest({ steps: 0 });
          const sprint = await insertSprint(testDb.db, project, { state: 'planned' });
          return { testCaseId: testCase.id, body: { executedBy: 'QA Tester', sprintId: sprint.id } };
        },
        message: /Active sprint/,
      },
    ])('error precedence: $name', async ({ arrange, message }) => {
      const { testCaseId, body } = await arrange();
      expectError(await start(testCaseId, body), 422, 'RULE_VIOLATION', message);
    });

    it('error precedence: an invalid body is reported before an unknown test case (400, not 404)', async () => {
      expectError(await start(UNKNOWN_ID, {}), 400, 'VALIDATION_ERROR');
    });

    it('allows several runs of the same test at once (E15)', async () => {
      const { testCase } = await newTest();
      const [a, b] = await Promise.all([start(testCase.id), start(testCase.id)]);
      expect([a.status, b.status]).toEqual([201, 201]);
      expect(testRunDetailSchema.parse(a.body).id).not.toBe(testRunDetailSchema.parse(b.body).id);
      expect(await runCount(testCase.id)).toBe(2);
    });
  });

  // ---- Locks (INVARIANTS 22-23): another transaction holds the project row -----------------------

  describe('locks', () => {
    it('waits while another transaction archives the project, then refuses with 422 (E17)', async () => {
      const { project, testCase } = await newTest();
      const client = await testDb.pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('UPDATE projects SET archived_at = now() WHERE id = $1', [project.id]);

        const pending = start(testCase.id).then((res) => res);
        expect(await stillWaiting(pending)).toBe(true);

        await client.query('COMMIT');
        expectError(await pending, 422, 'RULE_VIOLATION', /Project is archived/);
        expect(await runCount(testCase.id)).toBe(0);
      } finally {
        await client.query('ROLLBACK').catch(() => undefined);
        client.release();
      }
    });

    it('waits for a step change made with the lock protocol, then copies the NEW step text', async () => {
      const { project, testCase, steps } = await newTest();
      const client = await testDb.pool.connect();
      try {
        // What a step edit does (Stream C): project lock first, then the test case, then the change.
        await client.query('BEGIN');
        await client.query('SELECT 1 FROM projects WHERE id = $1 FOR NO KEY UPDATE', [project.id]);
        await client.query('SELECT 1 FROM test_cases WHERE id = $1 FOR NO KEY UPDATE', [testCase.id]);
        await client.query(`UPDATE test_steps SET action = 'Edited while starting' WHERE id = $1`, [steps[0]!.id]);

        const pending = start(testCase.id).then((res) => res);
        expect(await stillWaiting(pending)).toBe(true);

        await client.query('COMMIT');
        const res = await pending;
        expect(res.status).toBe(201);
        expect(testRunDetailSchema.parse(res.body).steps[0]!.actionSnapshot).toBe('Edited while starting');
      } finally {
        await client.query('ROLLBACK').catch(() => undefined);
        client.release();
      }
    });
  });

  // ---- GET /runs/:runId -----------------------------------------------------------------------

  describe('GET /runs/:runId', () => {
    it('returns the run with its derived outcome, run-time links and steps in position order', async () => {
      const { project, testCase, steps } = await newTest();
      const requirement = await insertRequirement(testDb.db, await insertEpic(testDb.db, project));
      await insertLink(testDb.db, requirement, testCase);
      // Step results inserted in reverse order: the response must still be in position order.
      const inserted = await insertRun(testDb.db, testCase, [...steps].reverse(), { outcomes: ['failed', 'passed'] });

      const res = await request(app).get(`/api/v1/runs/${inserted.id}`);

      expect(res.status).toBe(200);
      const run = testRunDetailSchema.parse(res.body);
      expect(run).toMatchObject({ state: 'completed', outcome: 'failed', requirementIds: [requirement.id] });
      expect(run.finishedAt).not.toBeNull();
      expect(run.steps.map((s) => [s.position, s.outcome])).toEqual([
        [1, 'passed'],
        [2, 'failed'],
      ]);
      expect(run.steps[1]!.actualResult).not.toBe('');
    });

    it('is readable in an archived project (history stays visible)', async () => {
      const { testCase, steps } = await newTest({ archivedProject: true });
      const inserted = await insertRun(testDb.db, testCase, steps);
      const res = await request(app).get(`/api/v1/runs/${inserted.id}`);
      expect(res.status).toBe(200);
      expect(testRunDetailSchema.parse(res.body).outcome).toBe('passed');
    });

    it.each<{ name: string; runId: string; status: number; code: ApiErrorCode }>([
      { name: 'unknown run', runId: UNKNOWN_ID, status: 404, code: 'NOT_FOUND' },
      { name: 'run id is not a UUID', runId: 'abc', status: 400, code: 'VALIDATION_ERROR' },
    ])('$status $code: $name', async ({ runId, status, code }) => {
      expectError(await request(app).get(`/api/v1/runs/${runId}`), status, code);
    });
  });

  // ---- GET /test-cases/:testCaseId/runs -------------------------------------------------------

  describe('GET /test-cases/:testCaseId/runs', () => {
    const at = (minute: number) => new Date(Date.UTC(2026, 11, 18, 9, minute));

    it("lists the test's runs newest first, with derived outcomes and the links of their start time", async () => {
      const { project, testCase, steps } = await newTest();
      const requirement = await insertRequirement(testDb.db, await insertEpic(testDb.db, project));
      await insertLink(testDb.db, requirement, testCase);
      const passed = await insertRun(testDb.db, testCase, steps, { startedAt: at(0) });
      const aborted = await insertRun(testDb.db, testCase, steps, {
        outcomes: ['passed', null],
        state: 'aborted',
        startedAt: at(1),
      });
      // Unlinked before the next runs: they must not list the requirement, the older ones still do.
      await testDb.db.delete(requirementTests).where(eq(requirementTests.testCaseId, testCase.id));
      const failed = await insertRun(testDb.db, testCase, steps, { outcomes: ['passed', 'failed'], startedAt: at(2) });
      const running = await insertRun(testDb.db, testCase, steps, { outcomes: [null, null], startedAt: at(3) });
      // Another test's run is not listed.
      const other = await insertTestCase(testDb.db, project);
      await insertRun(testDb.db, other.testCase, other.steps, { startedAt: at(4) });

      const res = await request(app).get(`/api/v1/test-cases/${testCase.id}/runs`);

      expect(res.status).toBe(200);
      const runs = runList.parse(res.body);
      expect(runs.map((r) => [r.id, r.outcome, r.requirementIds])).toEqual([
        [running.id, 'in_progress', []],
        [failed.id, 'failed', []],
        [aborted.id, 'aborted', [requirement.id]],
        [passed.id, 'passed', [requirement.id]],
      ]);
    });

    it('returns an empty list for a test case without runs', async () => {
      const { testCase } = await newTest();
      const res = await request(app).get(`/api/v1/test-cases/${testCase.id}/runs`);
      expect(res.status).toBe(200);
      expect(runList.parse(res.body)).toEqual([]);
    });

    it('is readable in an archived project', async () => {
      const { testCase, steps } = await newTest({ archivedProject: true });
      await insertRun(testDb.db, testCase, steps);
      const res = await request(app).get(`/api/v1/test-cases/${testCase.id}/runs`);
      expect(runList.parse(res.body)).toHaveLength(1);
    });

    it.each<{ name: string; testCaseId: string; status: number; code: ApiErrorCode }>([
      { name: 'unknown test case', testCaseId: UNKNOWN_ID, status: 404, code: 'NOT_FOUND' },
      { name: 'test case id is not a UUID', testCaseId: 'abc', status: 400, code: 'VALIDATION_ERROR' },
    ])('$status $code: $name', async ({ testCaseId, status, code }) => {
      expectError(await request(app).get(`/api/v1/test-cases/${testCaseId}/runs`), status, code);
    });
  });
});
