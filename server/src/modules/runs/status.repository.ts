import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  deriveRequirementStatus,
  deriveRunOutcome,
  deriveTestStatus,
  type RequirementStatus,
  type RunForStatus,
  type RunState,
  type StepOutcome,
  type StepText,
  type TestStatus,
} from '@ripple/shared';
import { requirementTests, stepResults, testCases, testRuns, testSteps } from '../../db/schema/index.js';

// Data access for derived statuses (FR-20, FR-21). Owner: stream D.
//
// Three parts:
// 1. load*    - bulk queries: a fixed number of queries however many ids are asked for (no N+1).
// 2. build*   - pure functions: group the rows and call the shared rules in @ripple/shared
//    (shared/src/status/derive.ts). No status rule is written here, and no status is ever stored.
// 3. compute* - load + build in one call. status.service.ts (created by the integration
//    scaffold, A1) returns these from getTestStatuses / getRequirementStatuses.

/**
 * Any Drizzle Postgres database or transaction. Only `select` is needed, so the service can
 * call these queries inside a transaction too.
 */
export type StatusReader = Pick<PgDatabase<PgQueryResultHKT>, 'select'>;

// ---- Row shapes returned by the queries --------------------------------------------------------

export interface RunRow {
  id: string;
  testCaseId: string;
  state: RunState;
  startedAt: Date;
}

/** One step of a run: its outcome and the step text copied when the run started. */
export interface StepResultRow {
  runId: string;
  position: number;
  outcome: StepOutcome | null;
  actionSnapshot: string;
  expectedSnapshot: string;
}

/** One current step of a test case. */
export interface CurrentStepRow {
  testCaseId: string;
  position: number;
  action: string;
  expectedResult: string;
}

export interface TestStatusRows {
  runs: RunRow[];
  stepResults: StepResultRow[];
  currentSteps: CurrentStepRow[];
}

/** A current requirement <-> test link whose test case is not archived. */
export interface RequirementTestLinkRow {
  requirementId: string;
  testCaseId: string;
}

// ---- Queries -----------------------------------------------------------------------------------

/**
 * Everything needed for the status of these test cases, in three queries:
 * all of their runs, the step results of those runs, and their current steps.
 * Every run is loaded (aborted ones too): choosing the run that decides is a status rule (E3, E5),
 * so it stays in deriveTestStatus instead of being repeated in SQL.
 */
export async function loadTestStatusRows(db: StatusReader, testCaseIds: readonly string[]): Promise<TestStatusRows> {
  if (testCaseIds.length === 0) return { runs: [], stepResults: [], currentSteps: [] };
  const ids = [...testCaseIds];

  const runs = await db
    .select({
      id: testRuns.id,
      testCaseId: testRuns.testCaseId,
      state: testRuns.state,
      startedAt: testRuns.startedAt,
    })
    .from(testRuns)
    .where(inArray(testRuns.testCaseId, ids));

  // Joined through test_runs, so the condition stays one short list of test case ids.
  const results = await db
    .select({
      runId: stepResults.runId,
      position: stepResults.position,
      outcome: stepResults.outcome,
      actionSnapshot: stepResults.actionSnapshot,
      expectedSnapshot: stepResults.expectedSnapshot,
    })
    .from(stepResults)
    .innerJoin(testRuns, eq(stepResults.runId, testRuns.id))
    .where(inArray(testRuns.testCaseId, ids))
    .orderBy(asc(stepResults.runId), asc(stepResults.position));

  const currentSteps = await db
    .select({
      testCaseId: testSteps.testCaseId,
      position: testSteps.position,
      action: testSteps.action,
      expectedResult: testSteps.expectedResult,
    })
    .from(testSteps)
    .where(inArray(testSteps.testCaseId, ids))
    .orderBy(asc(testSteps.testCaseId), asc(testSteps.position));

  return { runs, stepResults: results, currentSteps };
}

/**
 * The CURRENT links of these requirements, leaving out archived test cases (E10).
 * One query. A requirement with no row here has no tests (-> No Tests, Q11).
 */
export async function loadRequirementTestLinks(
  db: StatusReader,
  requirementIds: readonly string[],
): Promise<RequirementTestLinkRow[]> {
  if (requirementIds.length === 0) return [];
  return db
    .select({ requirementId: requirementTests.requirementId, testCaseId: requirementTests.testCaseId })
    .from(requirementTests)
    .innerJoin(testCases, eq(requirementTests.testCaseId, testCases.id))
    .where(and(inArray(requirementTests.requirementId, [...requirementIds]), isNull(testCases.archivedAt)));
}

// ---- Pure: rows -> statuses --------------------------------------------------------------------

/**
 * Status of every asked test case. Each id gets an entry; a test with no runs is Not Run.
 * Both step lists are sorted by position here as well: deriveTestStatus compares them in order,
 * and unordered lists would turn a passed test into Not Run (documented limitation, E6).
 */
export function buildTestStatuses(testCaseIds: readonly string[], rows: TestStatusRows): Map<string, TestStatus> {
  const runsByTest = groupBy(rows.runs, (run) => run.testCaseId);
  const resultsByRun = groupBy(rows.stepResults, (result) => result.runId);
  const stepsByTest = groupBy(rows.currentSteps, (step) => step.testCaseId);

  const statuses = new Map<string, TestStatus>();
  for (const testCaseId of testCaseIds) {
    const runs: RunForStatus[] = (runsByTest.get(testCaseId) ?? []).map((run) => {
      const results = byPosition(resultsByRun.get(run.id) ?? []);
      return {
        startedAt: run.startedAt,
        outcome: deriveRunOutcome(
          run.state,
          results.map((result) => result.outcome),
        ),
        steps: results.map((result): StepText => ({
          action: result.actionSnapshot,
          expectedResult: result.expectedSnapshot,
        })),
      };
    });
    const currentSteps = byPosition(stepsByTest.get(testCaseId) ?? []).map((step): StepText => ({
      action: step.action,
      expectedResult: step.expectedResult,
    }));
    statuses.set(testCaseId, deriveTestStatus(runs, currentSteps));
  }
  return statuses;
}

/**
 * Status of every asked requirement from its non-archived linked tests.
 * `testStatuses` must hold every test case in `links` (the service gets them from buildTestStatuses).
 * A missing one counts as Not Run, so a requirement can never be shown Verified by mistake.
 */
export function buildRequirementStatuses(
  requirementIds: readonly string[],
  links: readonly RequirementTestLinkRow[],
  testStatuses: ReadonlyMap<string, TestStatus>,
): Map<string, RequirementStatus> {
  const linksByRequirement = groupBy(links, (link) => link.requirementId);

  const statuses = new Map<string, RequirementStatus>();
  for (const requirementId of requirementIds) {
    const linkedStatuses = (linksByRequirement.get(requirementId) ?? []).map(
      (link) => testStatuses.get(link.testCaseId) ?? 'not_run',
    );
    statuses.set(requirementId, deriveRequirementStatus(linkedStatuses));
  }
  return statuses;
}

// ---- Load + build ------------------------------------------------------------------------------

/** Status of each test case. 3 queries (none for an empty list). */
export async function computeTestStatuses(
  db: StatusReader,
  testCaseIds: readonly string[],
): Promise<Map<string, TestStatus>> {
  const ids = unique(testCaseIds);
  return buildTestStatuses(ids, await loadTestStatusRows(db, ids));
}

/**
 * Status of each requirement from its current, non-archived linked tests.
 * 1 query for the links + 3 for the linked tests' statuses (only 1 when nothing is linked).
 */
export async function computeRequirementStatuses(
  db: StatusReader,
  requirementIds: readonly string[],
): Promise<Map<string, RequirementStatus>> {
  const ids = unique(requirementIds);
  const links = await loadRequirementTestLinks(db, ids);
  // A test linked to several requirements is loaded once (computeTestStatuses removes duplicates).
  const testStatuses = await computeTestStatuses(
    db,
    links.map((link) => link.testCaseId),
  );
  return buildRequirementStatuses(ids, links, testStatuses);
}

// ---- Small helpers -----------------------------------------------------------------------------

/** Groups items by a key, keeping their order. (Map.groupBy needs ES2024; the project targets ES2023.) */
function groupBy<T>(items: readonly T[], keyOf: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(keyOf(item));
    if (group) group.push(item);
    else groups.set(keyOf(item), [item]);
  }
  return groups;
}

/** The ids without duplicates, in their first order. */
function unique(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

/** A copy sorted by position (the input is not changed). */
function byPosition<T extends { position: number }>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.position - b.position);
}
