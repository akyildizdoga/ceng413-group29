import type { RequirementStatus, RunState, StepOutcome, TestStatus } from '@ripple/shared';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { DbOrTx } from '../../db/client.js';
import { deleteChildAndRenumber, reorderChildren } from '../../db/helpers.js';
import * as schema from '../../db/schema/index.js';
import { requirementTests, testSteps } from '../../db/schema/index.js';
import { createTestDatabase, type TestDatabase } from '../../test/db.js';
import {
  insertEpic,
  insertLink,
  insertProject,
  insertRequirement,
  insertRun,
  insertTestCase,
  type ProjectRow,
  type RequirementRow,
  type TestCaseRow,
  type TestStepRow,
} from '../../test/fixtures.js';
import { testDatabaseUrl } from '../../test/helpers.js';
import { getRequirementStatuses, getTestStatuses } from './status.service.js';

// The public status service (FR-20, FR-21) on a real, migrated, throw-away database.
// Runs only when TEST_DATABASE_URL is set. Test data comes from the shared fixtures (server/src/test).
// The pure grouping is unit-tested in status.repository.test.ts; the rules themselves in
// shared/src/status/derive.test.ts. Here: the queries, ordering, archived tests and query counts.

/** Start time of a run: minutes after a fixed moment; only the order matters. */
const at = (minute: number) => new Date(Date.UTC(2026, 11, 18, 9, minute));

interface RunSpec {
  /** Per step; null = not recorded yet. */
  outcomes: (StepOutcome | null)[];
  /** Defaults to completed when every step has an outcome, else in_progress (as insertRun does). */
  state?: RunState;
  minute: number;
}

const PASSED: RunSpec = { outcomes: ['passed', 'passed'], minute: 0 };
const FAILED: RunSpec = { outcomes: ['passed', 'failed'], minute: 0 };

describe.skipIf(!testDatabaseUrl)('status service (real database)', () => {
  let testDb: TestDatabase;
  let db: DbOrTx;
  /** Number of SQL statements sent through `counting`; used to prove there is no N+1. */
  let queryCount = 0;
  let counting: DbOrTx;

  beforeAll(async () => {
    testDb = await createTestDatabase();
    db = testDb.db;
    counting = drizzle(testDb.pool, { schema, logger: { logQuery: () => void (queryCount += 1) } });
  });

  afterAll(async () => {
    await testDb?.close();
  });

  async function counted<T>(call: (db: DbOrTx) => Promise<T>): Promise<{ result: T; queries: number }> {
    queryCount = 0;
    const result = await call(counting);
    return { result, queries: queryCount };
  }

  /** A project with one requirement; every test makes its own, so tests never share rows. */
  async function newRequirement(project?: ProjectRow) {
    const p = project ?? (await insertProject(db));
    const requirement = await insertRequirement(db, await insertEpic(db, p));
    return { project: p, requirement };
  }

  /** A test case with 2 steps, linked to the requirement, with the given runs. */
  async function linkedTest(project: ProjectRow, requirement: RequirementRow, runs: RunSpec[], archived = false) {
    const { testCase, steps } = await insertTestCase(db, project, { archived });
    await insertLink(db, requirement, testCase);
    for (const run of runs) {
      await insertRun(db, testCase, steps, { outcomes: run.outcomes, state: run.state, startedAt: at(run.minute) });
    }
    return { testCase, steps };
  }

  // ---- Test and requirement status from runs ----------------------------------------------------

  it.each<{ name: string; runs: RunSpec[]; test: TestStatus; requirement: RequirementStatus }>([
    { name: 'no runs', runs: [], test: 'not_run', requirement: 'waiting' },
    { name: 'every step passed [I]', runs: [PASSED], test: 'passed', requirement: 'verified' },
    { name: 'a step failed [I]', runs: [FAILED], test: 'failed', requirement: 'failed' },
    {
      name: 'in progress, nothing recorded (Q10)',
      runs: [{ outcomes: [null, null], minute: 0 }],
      test: 'in_progress',
      requirement: 'waiting',
    },
    {
      name: 'in progress, all recorded steps passed so far: not Passed until completed',
      runs: [{ outcomes: ['passed', 'passed'], state: 'in_progress', minute: 0 }],
      test: 'in_progress',
      requirement: 'waiting',
    },
    {
      name: 'in progress with a failed step: Failed at once',
      runs: [{ outcomes: ['failed', null], minute: 0 }],
      test: 'failed',
      requirement: 'failed',
    },
    {
      name: 'the only run was aborted (E5)',
      runs: [{ outcomes: ['passed', 'passed'], state: 'aborted', minute: 0 }],
      test: 'not_run',
      requirement: 'waiting',
    },
    {
      name: 'a newer aborted run is ignored (E5)',
      runs: [PASSED, { outcomes: ['failed', null], state: 'aborted', minute: 5 }],
      test: 'passed',
      requirement: 'verified',
    },
    {
      name: 'a re-run started after a pass (E4)',
      runs: [PASSED, { outcomes: [null, null], minute: 5 }],
      test: 'in_progress',
      requirement: 'waiting',
    },
    {
      name: 'the latest run decides: failed, then passed (E3)',
      runs: [FAILED, { ...PASSED, minute: 5 }],
      test: 'passed',
      requirement: 'verified',
    },
    {
      name: 'concurrent runs: the one started later decides, even unfinished (E15)',
      runs: [PASSED, { outcomes: ['passed', null], minute: 1 }],
      test: 'in_progress',
      requirement: 'waiting',
    },
  ])('$name -> test $test, requirement $requirement', async ({ runs, test, requirement }) => {
    const { project, requirement: req } = await newRequirement();
    const { testCase } = await linkedTest(project, req, runs);

    expect((await getTestStatuses(db, [testCase.id])).get(testCase.id)).toBe(test);
    expect((await getRequirementStatuses(db, [req.id])).get(req.id)).toBe(requirement);
  });

  // ---- Changed steps after a pass (E6) ---------------------------------------------------------

  type StepChange = (testCase: TestCaseRow, steps: TestStepRow[]) => Promise<unknown>;
  const addStep: StepChange = (tc) =>
    db.insert(testSteps).values({ testCaseId: tc.id, position: 3, action: 'Log out', expectedResult: 'Logged out' });
  const editAction: StepChange = (_tc, steps) =>
    db.update(testSteps).set({ action: 'Something else' }).where(eq(testSteps.id, steps[1]!.id));
  const editExpected: StepChange = (_tc, steps) =>
    db.update(testSteps).set({ expectedResult: 'Something else' }).where(eq(testSteps.id, steps[1]!.id));
  const removeStep: StepChange = (tc, steps) =>
    testDb.db.transaction((tx) => deleteChildAndRenumber(tx, 'testSteps', tc.id, steps[1]!.id));
  const reorder: StepChange = (tc, steps) =>
    testDb.db.transaction((tx) => reorderChildren(tx, 'testSteps', tc.id, [steps[1]!.id, steps[0]!.id]));

  it.each<{ name: string; change: StepChange }>([
    { name: 'a step added', change: addStep },
    { name: "a step's action edited", change: editAction },
    { name: "only a step's expected result edited", change: editExpected },
    { name: 'a step removed', change: removeStep },
    { name: 'the steps reordered', change: reorder },
  ])('$name after a pass -> test Not Run, requirement Waiting (E6)', async ({ change }) => {
    const { project, requirement } = await newRequirement();
    const { testCase, steps } = await linkedTest(project, requirement, [PASSED]);
    expect((await getTestStatuses(db, [testCase.id])).get(testCase.id)).toBe('passed');

    await change(testCase, steps);

    expect((await getTestStatuses(db, [testCase.id])).get(testCase.id)).toBe('not_run');
    expect((await getRequirementStatuses(db, [requirement.id])).get(requirement.id)).toBe('waiting');
  });

  // ---- Requirements with several tests ---------------------------------------------------------

  it.each<{ name: string; tests: (RunSpec | null)[]; expected: RequirementStatus }>([
    { name: 'no linked tests (Q11)', tests: [], expected: 'no_tests' },
    { name: 'all linked tests passed [I]', tests: [PASSED, PASSED], expected: 'verified' },
    { name: 'one passed, one failed [I]', tests: [PASSED, FAILED], expected: 'failed' },
    { name: 'one passed, one not run [I]', tests: [PASSED, null], expected: 'waiting' },
    {
      name: 'one passed, one in progress (Q10)',
      tests: [PASSED, { outcomes: [null, null], minute: 0 }],
      expected: 'waiting',
    },
    { name: 'one failed, one not run: Failed wins', tests: [FAILED, null], expected: 'failed' },
  ])('requirement with mixed tests: $name -> $expected', async ({ tests, expected }) => {
    const { project, requirement } = await newRequirement();
    for (const run of tests) await linkedTest(project, requirement, run ? [run] : []);
    expect((await getRequirementStatuses(db, [requirement.id])).get(requirement.id)).toBe(expected);
  });

  it.each<{ name: string; tests: { run: RunSpec; archived: boolean }[]; expected: RequirementStatus }>([
    {
      name: 'only an archived (passed) test -> No Tests',
      tests: [{ run: PASSED, archived: true }],
      expected: 'no_tests',
    },
    {
      name: 'an archived failed test does not fail the requirement',
      tests: [
        { run: FAILED, archived: true },
        { run: PASSED, archived: false },
      ],
      expected: 'verified',
    },
  ])('archived tests are left out of requirement status (E10): $name', async ({ tests, expected }) => {
    const { project, requirement } = await newRequirement();
    for (const t of tests) await linkedTest(project, requirement, [t.run], t.archived);
    expect((await getRequirementStatuses(db, [requirement.id])).get(requirement.id)).toBe(expected);
  });

  it('an archived test still has its own status (its history is kept, E10)', async () => {
    const { project, requirement } = await newRequirement();
    const { testCase } = await linkedTest(project, requirement, [FAILED], true);
    expect((await getTestStatuses(db, [testCase.id])).get(testCase.id)).toBe('failed');
  });

  it('uses the CURRENT links: a test unlinked after its run no longer counts (history keeps the run-time link)', async () => {
    const { project, requirement } = await newRequirement();
    const { testCase } = await linkedTest(project, requirement, [FAILED]);
    expect((await getRequirementStatuses(db, [requirement.id])).get(requirement.id)).toBe('failed');

    await db.delete(requirementTests).where(eq(requirementTests.testCaseId, testCase.id));

    expect((await getRequirementStatuses(db, [requirement.id])).get(requirement.id)).toBe('no_tests');
  });

  // ---- Many ids, empty lists, unknown ids, query counts -----------------------------------------

  it('answers many ids in one call with a fixed number of queries (no N+1)', async () => {
    const { project, requirement: reqVerified } = await newRequirement();
    const { requirement: reqFailed } = await newRequirement(project);
    const { requirement: reqNoTests } = await newRequirement(project);
    const { testCase: tcPass } = await linkedTest(project, reqVerified, [PASSED]);
    await insertLink(db, reqFailed, tcPass); // one test linked to two requirements (E9)
    const { testCase: tcFail } = await linkedTest(project, reqFailed, [FAILED]);
    const { testCase: tcNone } = await insertTestCase(db, project);

    const one = await counted((d) => getTestStatuses(d, [tcPass.id]));
    const many = await counted((d) => getTestStatuses(d, [tcPass.id, tcFail.id, tcNone.id, tcPass.id]));
    expect(Object.fromEntries(many.result)).toEqual({
      [tcPass.id]: 'passed',
      [tcFail.id]: 'failed',
      [tcNone.id]: 'not_run',
    });
    expect(one.queries).toBe(3);
    expect(many.queries).toBe(3);

    const reqs = await counted((d) => getRequirementStatuses(d, [reqVerified.id, reqFailed.id, reqNoTests.id]));
    expect(Object.fromEntries(reqs.result)).toEqual({
      [reqVerified.id]: 'verified',
      [reqFailed.id]: 'failed',
      [reqNoTests.id]: 'no_tests',
    });
    expect(reqs.queries).toBe(4); // 1 for the links + 3 for the linked tests
  });

  it.each<{ name: string; call: (db: DbOrTx) => Promise<Map<string, string>> }>([
    { name: 'test list', call: (d) => getTestStatuses(d, []) },
    { name: 'requirement list', call: (d) => getRequirementStatuses(d, []) },
  ])('an empty $name returns an empty map and sends no query', async ({ call }) => {
    const { result, queries } = await counted(call);
    expect(result.size).toBe(0);
    expect(queries).toBe(0);
  });

  it('unknown ids are keys of the result too: Not Run / No Tests', async () => {
    const unknown = '00000000-0000-4000-8000-000000000000';
    expect(Object.fromEntries(await getTestStatuses(db, [unknown]))).toEqual({ [unknown]: 'not_run' });
    const reqs = await counted((d) => getRequirementStatuses(d, [unknown]));
    expect(Object.fromEntries(reqs.result)).toEqual({ [unknown]: 'no_tests' });
    expect(reqs.queries).toBe(1); // nothing linked, so the test-status queries are skipped
  });

  it('works inside a caller transaction', async () => {
    const { project, requirement } = await newRequirement();
    const { testCase } = await linkedTest(project, requirement, [PASSED]);
    const [tests, reqs] = await testDb.db.transaction(async (tx) => [
      await getTestStatuses(tx, [testCase.id]),
      await getRequirementStatuses(tx, [requirement.id]),
    ]);
    expect(tests.get(testCase.id)).toBe('passed');
    expect(reqs.get(requirement.id)).toBe('verified');
  });
});
