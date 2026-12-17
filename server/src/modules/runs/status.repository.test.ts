import type { RequirementStatus, RunState, StepOutcome, TestStatus } from '@ripple/shared';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { describe, expect, expectTypeOf, it } from 'vitest';
import type * as schema from '../../db/schema/index.js';
import {
  buildRequirementStatuses,
  buildTestStatuses,
  type CurrentStepRow,
  type RequirementTestLinkRow,
  type RunRow,
  type StatusReader,
  type StepResultRow,
  type TestStatusRows,
} from './status.repository.js';

// Pure half of the status repository: rows -> statuses, no database.
// The queries (load*) and the load + build functions (compute*) are tested against a real,
// migrated database in status.repository.integration.test.ts.

// ---- Builders ----------------------------------------------------------------------------------

const TC = 'tc-1';
/** The test's steps as written by default: action text per position. */
const STEPS = ['open login page', 'submit valid password'];

/** Current steps; each expected result is `<action> ok` (as in every run snapshot) unless given. */
const currentSteps = (
  testCaseId: string,
  actions: readonly string[],
  expectedResults: readonly string[] = [],
): CurrentStepRow[] =>
  actions.map((action, position) => ({
    testCaseId,
    position,
    action,
    expectedResult: expectedResults[position] ?? `${action} ok`,
  }));

interface RunSpec {
  id: string;
  state: RunState;
  /** Minutes after a fixed time; only the order matters. */
  startedMinute: number;
  /** One entry per step; null = not recorded yet. */
  outcomes: readonly (StepOutcome | null)[];
  /** The step text the run copied when it started (defaults to STEPS). */
  snapshot?: readonly string[];
}

/** All rows of one test case with the given runs and current steps. */
function rowsFor(
  runs: readonly RunSpec[],
  actions: readonly string[] = STEPS,
  testCaseId = TC,
  currentExpected: readonly string[] = [],
): TestStatusRows {
  const runRows: RunRow[] = runs.map((r) => ({
    id: r.id,
    testCaseId,
    state: r.state,
    startedAt: new Date(Date.UTC(2026, 11, 17, 10, r.startedMinute)),
  }));
  const resultRows: StepResultRow[] = runs.flatMap((r) =>
    (r.snapshot ?? STEPS).map((action, position) => ({
      runId: r.id,
      position,
      outcome: r.outcomes[position] ?? null,
      actionSnapshot: action,
      expectedSnapshot: `${action} ok`,
    })),
  );
  return { runs: runRows, stepResults: resultRows, currentSteps: currentSteps(testCaseId, actions, currentExpected) };
}

const merge = (...parts: TestStatusRows[]): TestStatusRows => ({
  runs: parts.flatMap((p) => p.runs),
  stepResults: parts.flatMap((p) => p.stepResults),
  currentSteps: parts.flatMap((p) => p.currentSteps),
});

const passedRun: RunSpec = { id: 'run-pass', state: 'completed', startedMinute: 0, outcomes: ['passed', 'passed'] };

// ---- Test status -------------------------------------------------------------------------------

describe('buildTestStatuses', () => {
  it.each<{
    name: string;
    runs: RunSpec[];
    actions?: string[];
    /** Current expected results, when they differ from the run snapshot. */
    currentExpected?: string[];
    expected: TestStatus;
  }>([
    { name: 'no runs -> Not Run', runs: [], expected: 'not_run' },
    {
      // Every step recorded as passed, so only ignoring the aborted state could make it look Passed.
      name: 'the only run was aborted -> Not Run (E5)',
      runs: [{ id: 'r1', state: 'aborted', startedMinute: 0, outcomes: ['passed', 'passed'] }],
      expected: 'not_run',
    },
    { name: 'completed, every step passed -> Passed [I]', runs: [passedRun], expected: 'passed' },
    {
      name: 'completed with a failed step -> Failed [I]',
      runs: [{ id: 'r1', state: 'completed', startedMinute: 0, outcomes: ['passed', 'failed'] }],
      expected: 'failed',
    },
    {
      name: 'a step fails while the run is still in progress -> Failed at once',
      runs: [{ id: 'r1', state: 'in_progress', startedMinute: 0, outcomes: ['failed', null] }],
      expected: 'failed',
    },
    {
      name: 'a newer aborted run is ignored; the passed run applies (E5)',
      runs: [passedRun, { id: 'r2', state: 'aborted', startedMinute: 5, outcomes: ['failed', null] }],
      expected: 'passed',
    },
    {
      name: 'a re-run in progress after a pass -> In Progress (E4)',
      runs: [passedRun, { id: 'r2', state: 'in_progress', startedMinute: 5, outcomes: [null, null] }],
      expected: 'in_progress',
    },
    {
      name: 'the latest run decides: failed, then passed -> Passed (E3)',
      runs: [
        { id: 'r1', state: 'completed', startedMinute: 0, outcomes: ['failed', null] },
        { ...passedRun, startedMinute: 5 },
      ],
      expected: 'passed',
    },
    {
      name: 'concurrent runs: the one started later decides, even unfinished (E15)',
      // r-early was finished (passed) after r-late had started; start order decides, not finish order.
      runs: [
        { id: 'r-early', state: 'completed', startedMinute: 0, outcomes: ['passed', 'passed'] },
        { id: 'r-late', state: 'in_progress', startedMinute: 1, outcomes: ['passed', null] },
      ],
      expected: 'in_progress',
    },
    {
      name: 'a step added after a pass -> Not Run (E6)',
      runs: [passedRun],
      actions: [...STEPS, 'log out'],
      expected: 'not_run',
    },
    {
      name: 'a step edited after a pass -> Not Run (E6)',
      runs: [passedRun],
      actions: [STEPS[0]!, 'submit WRONG password'],
      expected: 'not_run',
    },
    {
      // Same actions, only one expected result changed: both texts must count, not just the action.
      name: "only a step's expected result edited after a pass -> Not Run (E6)",
      runs: [passedRun],
      currentExpected: [`${STEPS[0]!} ok`, 'dashboard is shown'],
      expected: 'not_run',
    },
    {
      name: 'a step removed after a pass -> Not Run (E6)',
      runs: [passedRun],
      actions: [STEPS[0]!],
      expected: 'not_run',
    },
    {
      name: 'steps reordered after a pass -> Not Run (E6)',
      runs: [passedRun],
      actions: [STEPS[1]!, STEPS[0]!],
      expected: 'not_run',
    },
    {
      name: 'a failed test whose steps changed -> Not Run (E6 applies to any outcome)',
      runs: [{ id: 'r1', state: 'completed', startedMinute: 0, outcomes: ['passed', 'failed'] }],
      actions: [...STEPS, 'log out'],
      expected: 'not_run',
    },
  ])('$name', ({ runs, actions, currentExpected, expected }) => {
    expect(buildTestStatuses([TC], rowsFor(runs, actions, TC, currentExpected)).get(TC)).toBe(expected);
  });

  // Only ONE list is out of order in each row: if both were reversed the same way they would still
  // match without any sorting, and the test would prove nothing.
  it.each<{ name: string; shuffle: 'stepResults' | 'currentSteps' }>([
    { name: 'step results out of position order', shuffle: 'stepResults' },
    { name: 'current steps out of position order', shuffle: 'currentSteps' },
  ])('sorts by position, so row order cannot change the result: $name', ({ shuffle }) => {
    const rows = rowsFor([passedRun]);
    const shuffled: TestStatusRows = { ...rows, [shuffle]: [...rows[shuffle]].reverse() };
    expect(buildTestStatuses([TC], shuffled).get(TC)).toBe('passed');
  });

  it('answers many test cases in one call, each from its own rows', () => {
    const rows = merge(
      rowsFor([{ ...passedRun, id: 'a-run' }], STEPS, 'tc-a'),
      rowsFor([{ id: 'b-run', state: 'completed', startedMinute: 0, outcomes: ['failed', null] }], STEPS, 'tc-b'),
      rowsFor([], STEPS, 'tc-c'),
    );
    const statuses = buildTestStatuses(['tc-a', 'tc-b', 'tc-c', 'tc-unknown'], rows);
    expect(Object.fromEntries(statuses)).toEqual({
      'tc-a': 'passed',
      'tc-b': 'failed',
      'tc-c': 'not_run',
      'tc-unknown': 'not_run',
    });
  });

  it('returns an empty map for no ids', () => {
    expect(buildTestStatuses([], rowsFor([passedRun])).size).toBe(0);
  });
});

// ---- Requirement status ------------------------------------------------------------------------

describe('buildRequirementStatuses', () => {
  const REQ = 'req-1';
  const link = (testCaseId: string, requirementId = REQ): RequirementTestLinkRow => ({ requirementId, testCaseId });

  it.each<{ name: string; tests: Record<string, TestStatus>; expected: RequirementStatus }>([
    { name: 'no linked tests -> No Tests (Q11)', tests: {}, expected: 'no_tests' },
    { name: 'all linked tests passed -> Verified [I]', tests: { t1: 'passed', t2: 'passed' }, expected: 'verified' },
    { name: 'any linked test failed -> Failed [I]', tests: { t1: 'passed', t2: 'failed' }, expected: 'failed' },
    { name: 'some not run, none failed -> Waiting [I]', tests: { t1: 'passed', t2: 'not_run' }, expected: 'waiting' },
    {
      name: 'a test in progress counts as not run -> Waiting (Q10)',
      tests: { t1: 'in_progress' },
      expected: 'waiting',
    },
  ])('$name', ({ tests, expected }) => {
    const links = Object.keys(tests).map((id) => link(id));
    const statuses = buildRequirementStatuses([REQ], links, new Map(Object.entries(tests)));
    expect(statuses.get(REQ)).toBe(expected);
  });

  it('a linked test missing from the status map counts as Not Run, never as passed', () => {
    const statuses = buildRequirementStatuses([REQ], [link('t1'), link('t-missing')], new Map([['t1', 'passed']]));
    expect(statuses.get(REQ)).toBe('waiting');
  });

  it('answers many requirements in one call; one failing test fails every requirement it is linked to (E9)', () => {
    const links = [link('t-fail', 'req-a'), link('t-fail', 'req-b'), link('t-pass', 'req-b'), link('t-pass', 'req-c')];
    const tests = new Map<string, TestStatus>([
      ['t-fail', 'failed'],
      ['t-pass', 'passed'],
    ]);
    const statuses = buildRequirementStatuses(['req-a', 'req-b', 'req-c', 'req-d'], links, tests);
    expect(Object.fromEntries(statuses)).toEqual({
      'req-a': 'failed',
      'req-b': 'failed',
      'req-c': 'verified',
      'req-d': 'no_tests',
    });
  });
});

// ---- Rows -> test -> requirement, as the service will chain them -------------------------------

describe('test status feeding requirement status', () => {
  const links: RequirementTestLinkRow[] = [{ requirementId: 'req-1', testCaseId: TC }];
  const requirementStatus = (rows: TestStatusRows) =>
    buildRequirementStatuses(['req-1'], links, buildTestStatuses([TC], rows)).get('req-1');

  it.each<{ name: string; rows: TestStatusRows; expected: RequirementStatus }>([
    { name: 'passed test -> Verified', rows: rowsFor([passedRun]), expected: 'verified' },
    {
      name: 'a re-run started after the pass -> Waiting (E4)',
      rows: rowsFor([passedRun, { id: 'r2', state: 'in_progress', startedMinute: 5, outcomes: [null, null] }]),
      expected: 'waiting',
    },
    {
      name: 'a step added after the pass -> Waiting (E6)',
      rows: rowsFor([passedRun], [...STEPS, 'log out']),
      expected: 'waiting',
    },
  ])('$name', ({ rows, expected }) => {
    expect(requirementStatus(rows)).toBe(expected);
  });
});

// ---- Types -------------------------------------------------------------------------------------

describe('StatusReader', () => {
  it('accepts a Drizzle node-postgres database (checked by the type checker)', () => {
    expectTypeOf<NodePgDatabase<typeof schema>>().toExtend<StatusReader>();
  });
});
