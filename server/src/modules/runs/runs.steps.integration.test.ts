import { apiErrorSchema, testRunDetailSchema, type ApiErrorCode, type StepOutcome } from '@ripple/shared';
import type { Express } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp } from '../../test/app.js';
import { createTestDatabase, type TestDatabase } from '../../test/db.js';
import { insertProject, insertRun, insertTestCase } from '../../test/fixtures.js';
import { testDatabaseUrl } from '../../test/helpers.js';

// D2a-2: record step results, complete and abort a run (FR-19), over HTTP on a real, migrated,
// throw-away database. Every response is parsed with the shared contract.

const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
const PASSED = { outcome: 'passed', recordedBy: 'QA Tester' };

describe.skipIf(!testDatabaseUrl)('runs API: step results, complete, abort (real database)', () => {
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

  /**
   * A run of a 2-step test case in its own project. Default: in progress, nothing recorded.
   * `outcomes` sets the step results; `state` finishes the run.
   */
  async function newRun(
    options: { outcomes?: (StepOutcome | null)[]; state?: 'completed' | 'aborted'; archivedProject?: boolean } = {},
  ) {
    const project = await insertProject(testDb.db, { archived: options.archivedProject });
    const { testCase, steps } = await insertTestCase(testDb.db, project);
    const run = await insertRun(testDb.db, testCase, steps, {
      outcomes: options.outcomes ?? [null, null],
      state: options.state ?? 'in_progress',
    });
    return { project, run };
  }

  const record = (runId: string, position: number | string, body: object = PASSED) =>
    request(app).put(`/api/v1/runs/${runId}/steps/${position}`).send(body);
  const finish = (runId: string, action: 'complete' | 'abort') => request(app).post(`/api/v1/runs/${runId}/${action}`);

  async function readRun(runId: string) {
    const res = await request(app).get(`/api/v1/runs/${runId}`);
    expect(res.status).toBe(200);
    return testRunDetailSchema.parse(res.body);
  }

  function parseRun(res: request.Response) {
    expect(res.status).toBe(200);
    return testRunDetailSchema.parse(res.body);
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

  /** The three writes to a run, for the tables that apply to all of them. */
  const writes = [
    { name: 'record a step', send: (runId: string) => record(runId, 1) },
    { name: 'complete', send: (runId: string) => finish(runId, 'complete') },
    { name: 'abort', send: (runId: string) => finish(runId, 'abort') },
  ];

  // ---- PUT /runs/:runId/steps/:position --------------------------------------------------------

  describe('PUT /runs/:runId/steps/:position', () => {
    it('records a passed step; the run stays in progress (FR-19)', async () => {
      const { run } = await newRun();
      const result = parseRun(await record(run.id, 2, { outcome: 'passed', recordedBy: '  QA Tester  ' }));

      expect(result).toMatchObject({ state: 'in_progress', outcome: 'in_progress', finishedAt: null });
      const [step1, step2] = result.steps;
      expect(step1).toMatchObject({ position: 1, outcome: null, recordedBy: null, recordedAt: null });
      expect(step2).toMatchObject({ position: 2, outcome: 'passed', recordedBy: 'QA Tester', actualResult: '' });
      expect(step2!.recordedAt).not.toBeNull();
    });

    it('records a failed step with its actual result; the run is failed at once', async () => {
      const { run } = await newRun();
      const body = { outcome: 'failed', actualResult: 'Error 500', comment: 'Seen twice', recordedBy: 'QA Tester' };
      const result = parseRun(await record(run.id, 1, body));

      expect(result).toMatchObject({ state: 'in_progress', outcome: 'failed' });
      expect(result.steps[0]).toMatchObject({ outcome: 'failed', actualResult: 'Error 500', comment: 'Seen twice' });
    });

    it('re-recording a step overwrites its whole result while the run is in progress (Q18)', async () => {
      const { run } = await newRun();
      await record(run.id, 1, { outcome: 'failed', actualResult: 'Error 500', comment: 'flaky', recordedBy: 'Ann' });
      const result = parseRun(await record(run.id, 1, { outcome: 'passed', recordedBy: 'Bob' }));

      expect(result.outcome).toBe('in_progress');
      expect(result.steps).toHaveLength(2); // overwritten, not added
      expect(result.steps[0]).toMatchObject({ outcome: 'passed', actualResult: '', comment: '', recordedBy: 'Bob' });
    });

    it.each<{ name: string; body: object }>([
      { name: 'empty body', body: {} },
      { name: 'outcome missing', body: { recordedBy: 'QA Tester' } },
      { name: 'outcome Skipped (E19)', body: { outcome: 'skipped', recordedBy: 'QA Tester' } },
      { name: 'failed without actual result (E16)', body: { outcome: 'failed', recordedBy: 'QA Tester' } },
      {
        name: 'failed with a blank actual result (E16)',
        body: { outcome: 'failed', actualResult: '  ', recordedBy: 'QA' },
      },
      { name: 'blank recordedBy', body: { outcome: 'passed', recordedBy: '   ' } },
      { name: 'unknown field', body: { ...PASSED, extra: true } },
      { name: 'comment longer than 10 000 characters', body: { ...PASSED, comment: 'x'.repeat(10_001) } },
    ])('400 VALIDATION_ERROR: $name, and nothing is recorded', async ({ body }) => {
      const { run } = await newRun();
      expectError(await record(run.id, 1, body), 400, 'VALIDATION_ERROR');
      expect((await readRun(run.id)).steps[0]!.outcome).toBeNull();
    });

    it.each<{ name: string; runId?: string; position: string }>([
      { name: 'position 0 (positions are 1..n)', position: '0' },
      { name: 'negative position', position: '-1' },
      { name: 'position is not a number', position: 'abc' },
      { name: 'position is not whole', position: '1.5' },
      { name: 'position with 10 digits', position: '1234567890' },
      { name: 'run id is not a UUID', runId: 'not-a-uuid', position: '1' },
    ])('400 VALIDATION_ERROR: $name', async ({ runId, position }) => {
      expectError(await record(runId ?? UNKNOWN_ID, position), 400, 'VALIDATION_ERROR');
    });

    it.each<{
      name: string;
      arrange: () => Promise<string>;
      position: number;
      status: number;
      code: ApiErrorCode;
      message: RegExp;
    }>([
      {
        name: 'unknown run',
        arrange: async () => UNKNOWN_ID,
        position: 1,
        status: 404,
        code: 'NOT_FOUND',
        message: /Run not found/,
      },
      {
        name: 'position after the last step',
        arrange: async () => (await newRun()).run.id,
        position: 3,
        status: 404,
        code: 'NOT_FOUND',
        message: /Step not found/,
      },
      {
        name: 'completed run (finished runs are history, FR-24)',
        arrange: async () => (await newRun({ outcomes: ['passed', 'passed'], state: 'completed' })).run.id,
        position: 1,
        status: 422,
        code: 'RULE_VIOLATION',
        message: /Run is completed/,
      },
      {
        name: 'aborted run',
        arrange: async () => (await newRun({ outcomes: [null, null], state: 'aborted' })).run.id,
        position: 1,
        status: 422,
        code: 'RULE_VIOLATION',
        message: /Run is aborted/,
      },
    ])('$status $code: $name, and nothing changes', async ({ arrange, position, status, code, message }) => {
      const runId = await arrange();
      const before = runId === UNKNOWN_ID ? undefined : await readRun(runId);
      expectError(
        await record(runId, position, { outcome: 'failed', actualResult: 'x', recordedBy: 'QA' }),
        status,
        code,
        message,
      );
      if (before) expect(await readRun(runId)).toEqual(before);
    });

    // Order of checks: params / body -> run exists -> project archived -> run finished -> step exists.
    it.each<{
      name: string;
      arrange: () => Promise<string>;
      position: number;
      body?: object;
      status: number;
      message: RegExp;
    }>([
      {
        name: 'an invalid body is reported before an unknown run',
        arrange: async () => UNKNOWN_ID,
        position: 1,
        body: {},
        status: 400,
        message: /Invalid request body/,
      },
      {
        name: 'archived project AND finished run -> the project is reported',
        arrange: async () =>
          (await newRun({ outcomes: ['passed', 'passed'], state: 'completed', archivedProject: true })).run.id,
        position: 1,
        status: 422,
        message: /Project is archived/,
      },
      {
        name: 'finished run AND unknown position -> the run state is reported',
        arrange: async () => (await newRun({ outcomes: ['passed', 'passed'], state: 'completed' })).run.id,
        position: 9,
        status: 422,
        message: /Run is completed/,
      },
    ])('error precedence: $name', async ({ arrange, position, body, status, message }) => {
      const res = await record(await arrange(), position, body);
      expect(res.status).toBe(status);
      expect(apiErrorSchema.parse(res.body).error.message).toMatch(message);
    });
  });

  // ---- POST /runs/:runId/complete and /abort ---------------------------------------------------

  describe('POST /runs/:runId/complete', () => {
    it.each<{ outcomes: StepOutcome[]; outcome: string }>([
      { outcomes: ['passed', 'passed'], outcome: 'passed' },
      { outcomes: ['passed', 'failed'], outcome: 'failed' },
    ])('completes a run whose steps are all recorded: $outcomes -> $outcome', async ({ outcomes, outcome }) => {
      const { run } = await newRun({ outcomes });
      const result = parseRun(await finish(run.id, 'complete'));
      expect(result).toMatchObject({ state: 'completed', outcome });
      expect(result.finishedAt).not.toBeNull();
      expect(Date.parse(result.finishedAt!)).toBeGreaterThanOrEqual(Date.parse(result.startedAt));
    });

    it('422 while a step is not recorded (Q19); the run stays in progress', async () => {
      const { run } = await newRun({ outcomes: ['passed', null] });
      expectError(await finish(run.id, 'complete'), 422, 'RULE_VIOLATION', /Record every step .*\(1 not recorded\)/);
      expect(await readRun(run.id)).toMatchObject({ state: 'in_progress', finishedAt: null });
    });
  });

  describe('POST /runs/:runId/abort', () => {
    it('aborts a run with unrecorded steps; recorded results are kept (E5)', async () => {
      const { run } = await newRun({ outcomes: ['failed', null] });
      const result = parseRun(await finish(run.id, 'abort'));
      expect(result).toMatchObject({ state: 'aborted', outcome: 'aborted' });
      expect(result.finishedAt).not.toBeNull();
      expect(result.steps.map((s) => s.outcome)).toEqual(['failed', null]);
    });
  });

  describe.each(['complete', 'abort'] as const)('POST /runs/:runId/%s errors', (action) => {
    it.each<{ name: string; arrange: () => Promise<string>; status: number; code: ApiErrorCode; message: RegExp }>([
      {
        name: 'run id is not a UUID',
        arrange: async () => 'not-a-uuid',
        status: 400,
        code: 'VALIDATION_ERROR',
        message: /Invalid path/,
      },
      {
        name: 'unknown run',
        arrange: async () => UNKNOWN_ID,
        status: 404,
        code: 'NOT_FOUND',
        message: /Run not found/,
      },
      {
        name: 'completed run',
        arrange: async () => (await newRun({ outcomes: ['passed', 'passed'], state: 'completed' })).run.id,
        status: 422,
        code: 'RULE_VIOLATION',
        message: /Run is completed/,
      },
      {
        name: 'aborted run',
        arrange: async () => (await newRun({ outcomes: ['passed', 'passed'], state: 'aborted' })).run.id,
        status: 422,
        code: 'RULE_VIOLATION',
        message: /Run is aborted/,
      },
    ])('$status $code: $name', async ({ arrange, status, code, message }) => {
      const runId = await arrange();
      const before = status === 422 ? await readRun(runId) : undefined;
      expectError(await finish(runId, action), status, code, message);
      if (before) expect(await readRun(runId)).toEqual(before);
    });
  });

  // ---- Archived project (Q20, E17) -------------------------------------------------------------

  describe('archived project', () => {
    it.each(writes)('422: $name in an archived project, and nothing changes', async ({ send }) => {
      // Every step recorded, so complete would succeed if the project were not archived.
      const { run } = await newRun({ outcomes: ['passed', 'passed'], archivedProject: true });
      const before = await readRun(run.id);
      expectError(await send(run.id), 422, 'RULE_VIOLATION', /Project is archived/);
      expect(await readRun(run.id)).toEqual(before);
    });
  });

  // ---- Locks (INVARIANTS 22-23): project, then the run row --------------------------------------

  describe('locks', () => {
    it.each(writes)('$name waits while another transaction archives the project, then 422', async ({ send }) => {
      const { project, run } = await newRun({ outcomes: ['passed', 'passed'] });
      const client = await testDb.pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('UPDATE projects SET archived_at = now() WHERE id = $1', [project.id]);

        const pending = send(run.id).then((res) => res);
        expect(await stillWaiting(pending)).toBe(true);

        await client.query('COMMIT');
        expectError(await pending, 422, 'RULE_VIOLATION', /Project is archived/);
        expect((await readRun(run.id)).state).toBe('in_progress');
      } finally {
        await client.query('ROLLBACK').catch(() => undefined);
        client.release();
      }
    });

    // The other transaction holds only the run row, so these two prove the run-row lock on its own.
    it('a record waits for a complete that holds the run row, then sees the finished run (422)', async () => {
      const { run } = await newRun({ outcomes: ['passed', 'passed'] });
      const client = await testDb.pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT 1 FROM test_runs WHERE id = $1 FOR NO KEY UPDATE', [run.id]);
        await client.query(
          `UPDATE test_runs SET state = 'completed', finished_at = greatest(now(), started_at) WHERE id = $1`,
          [run.id],
        );

        const pending = record(run.id, 1, { outcome: 'failed', actualResult: 'late', recordedBy: 'QA' }).then((r) => r);
        expect(await stillWaiting(pending)).toBe(true);

        await client.query('COMMIT');
        expectError(await pending, 422, 'RULE_VIOLATION', /Run is completed/);
        expect((await readRun(run.id)).steps[0]!.outcome).toBe('passed');
      } finally {
        await client.query('ROLLBACK').catch(() => undefined);
        client.release();
      }
    });

    it('a complete waits for a record of the last step that holds the run row, then completes', async () => {
      const { run } = await newRun({ outcomes: ['passed', null] });
      const client = await testDb.pool.connect();
      try {
        await client.query('BEGIN');
        await client.query('SELECT 1 FROM test_runs WHERE id = $1 FOR NO KEY UPDATE', [run.id]);
        await client.query(
          `UPDATE step_results SET outcome = 'passed', recorded_by = 'Other tester', recorded_at = now()
           WHERE run_id = $1 AND position = 2`,
          [run.id],
        );

        const pending = finish(run.id, 'complete').then((r) => r);
        expect(await stillWaiting(pending)).toBe(true);

        await client.query('COMMIT');
        expect(parseRun(await pending)).toMatchObject({ state: 'completed', outcome: 'passed' });
      } finally {
        await client.query('ROLLBACK').catch(() => undefined);
        client.release();
      }
    });

    it('record + complete at the same time: one valid order, never a completed run with an unrecorded step', async () => {
      const { run } = await newRun({ outcomes: ['passed', null] });
      const [recorded, completed] = await Promise.all([record(run.id, 2), finish(run.id, 'complete')]);

      expect(recorded.status).toBe(200);
      const final = await readRun(run.id);
      expect(final.steps.map((s) => s.outcome)).toEqual(['passed', 'passed']);
      if (completed.status === 200) {
        expect(final.state).toBe('completed'); // the record went first
      } else {
        expectError(completed, 422, 'RULE_VIOLATION', /1 not recorded/); // the complete went first
        expect(final.state).toBe('in_progress');
      }
    });
  });
});
