import { and, asc, count, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { RecordStepResultInput, StartRunInput, TestRun, TestRunDetail } from '@ripple/shared';
import type { Db, DbOrTx, Tx } from '../../db/client.js';
import { assertProjectWritable } from '../../db/helpers.js';
import {
  requirements,
  requirementTests,
  sprints,
  stepResults,
  testCases,
  testRunRequirements,
  testRuns,
  testSteps,
} from '../../db/schema/index.js';
import { notFound, ruleViolation } from '../../http/errors.js';
import { findRunDetail, listRuns } from './runs.repository.js';

// Test runs: start a run (FR-18), record step results, complete or abort a run (FR-19), and read
// runs (FR-18, FR-24). Owner: stream D.
// Runs and step results are never deleted, and a finished run is never edited (FR-24).
// Writes follow the locking protocol in docs/INVARIANTS.md 22-25: project -> test case -> sprint,
// and project -> run row for the writes to a run.

/**
 * Starts a run of a test case, in one transaction:
 * the run row, one step result per current step (a copy of the step text) and a copy of the test's
 * current requirement links (Q6). Several runs of the same test may be in progress at once (E15).
 */
export async function startRun(db: Db, testCaseId: string, input: StartRunInput): Promise<TestRunDetail> {
  return db.transaction(async (tx) => {
    // 1. Find the project. No lock yet: the lock order starts at the project (INVARIANTS 23),
    //    so every decision below is made again on rows read under the locks.
    const [found] = await tx
      .select({ projectId: testCases.projectId })
      .from(testCases)
      .where(eq(testCases.id, testCaseId));
    if (!found) throw notFound('Test case');
    const { projectId } = found;

    // 2. Project FOR NO KEY UPDATE; 422 if archived (E17). Other writes in this project wait for us.
    await assertProjectWritable(tx, projectId);

    // 3. Test case FOR SHARE: archiving it or changing its steps / links waits until our copies are made.
    //    FOR SHARE is allowed here because this transaction never updates the test case (INVARIANTS 25).
    const [testCase] = await tx
      .select({ archivedAt: testCases.archivedAt })
      .from(testCases)
      .where(eq(testCases.id, testCaseId))
      .for('share');
    if (!testCase) throw notFound('Test case'); // deleted between steps 1 and 3
    if (testCase.archivedAt) throw ruleViolation('Test case is archived: unarchive it before running it');

    // 4. Optional sprint FOR SHARE: it must be this project's Active sprint (Q7).
    if (input.sprintId) {
      const [sprint] = await tx
        .select({ state: sprints.state })
        .from(sprints)
        .where(and(eq(sprints.id, input.sprintId), eq(sprints.projectId, projectId)))
        .for('share');
      if (sprint?.state !== 'active') throw ruleViolation("A run can only be tagged with this project's Active sprint");
    }

    // 5. The current steps, read once in position order: the "has steps" check (E2) and the copy
    //    below use the same list.
    const steps = await tx
      .select({
        id: testSteps.id,
        position: testSteps.position,
        action: testSteps.action,
        expectedResult: testSteps.expectedResult,
      })
      .from(testSteps)
      .where(eq(testSteps.testCaseId, testCaseId))
      .orderBy(asc(testSteps.position));
    if (steps.length === 0) throw ruleViolation('A test case without steps cannot be run');

    // 6. The run (state in_progress, started now) and one unrecorded step result per step.
    const [run] = await tx
      .insert(testRuns)
      .values({
        projectId,
        testCaseId,
        sprintId: input.sprintId ?? null,
        executedBy: input.executedBy,
        notes: input.notes,
      })
      .returning({ id: testRuns.id });
    const runId = run!.id;
    await tx.insert(stepResults).values(
      steps.map((step) => ({
        runId,
        stepId: step.id,
        position: step.position,
        actionSnapshot: step.action,
        expectedSnapshot: step.expectedResult,
      })),
    );

    // 7. The requirements the test is linked to right now, kept for history (Q6).
    const links = await tx
      .select({ requirementId: requirementTests.requirementId })
      .from(requirementTests)
      .where(eq(requirementTests.testCaseId, testCaseId));
    if (links.length > 0) {
      await tx
        .insert(testRunRequirements)
        .values(links.map((link) => ({ projectId, runId, requirementId: link.requirementId })));
    }

    return (await findRunDetail(tx, runId))!;
  });
}

/**
 * Records the result of one step of a run in progress (PUT /runs/:runId/steps/:position).
 * Recording a step again overwrites its result while the run is in progress (Q18).
 * A failed step needs an actual result (E16): the shared contract refuses it (400), the database check backs it up.
 */
export async function recordStepResult(
  db: Db,
  runId: string,
  position: number,
  input: RecordStepResultInput,
): Promise<TestRunDetail> {
  return db.transaction(async (tx) => {
    await lockRunInProgress(tx, runId);
    const [recorded] = await tx
      .update(stepResults)
      .set({
        outcome: input.outcome,
        actualResult: input.actualResult,
        comment: input.comment,
        recordedBy: input.recordedBy,
        recordedAt: sql`now()`,
      })
      .where(and(eq(stepResults.runId, runId), eq(stepResults.position, position)))
      .returning({ id: stepResults.id });
    if (!recorded) throw notFound('Step');
    return (await findRunDetail(tx, runId))!;
  });
}

/** Completes a run in progress (POST /runs/:runId/complete); only when every step is recorded (Q19). */
export async function completeRun(db: Db, runId: string): Promise<TestRunDetail> {
  return db.transaction(async (tx) => {
    await lockRunInProgress(tx, runId);
    const [unrecorded] = await tx
      .select({ n: count() })
      .from(stepResults)
      .where(and(eq(stepResults.runId, runId), isNull(stepResults.outcome)));
    if (unrecorded!.n > 0) {
      throw ruleViolation(`Record every step before completing the run (${unrecorded!.n} not recorded)`);
    }
    return finishRun(tx, runId, 'completed');
  });
}

/** Aborts a run in progress (POST /runs/:runId/abort). Unrecorded steps stay unrecorded; the run no longer counts (E5). */
export async function abortRun(db: Db, runId: string): Promise<TestRunDetail> {
  return db.transaction(async (tx) => {
    await lockRunInProgress(tx, runId);
    return finishRun(tx, runId, 'aborted');
  });
}

/**
 * The start of every write to a run (Q20, INVARIANTS 22-23):
 * 1. unlocked read of the run's project (404 if the run is missing);
 * 2. the project through assertProjectWritable (FOR NO KEY UPDATE; 422 if archived, E17);
 * 3. the run row FOR NO KEY UPDATE, and its state read under that lock: a run finished by a concurrent
 *    request is seen as finished here, so a finished run is never changed (422).
 */
async function lockRunInProgress(tx: Tx, runId: string): Promise<void> {
  const [found] = await tx.select({ projectId: testRuns.projectId }).from(testRuns).where(eq(testRuns.id, runId));
  if (!found) throw notFound('Run');
  await assertProjectWritable(tx, found.projectId);
  const [run] = await tx
    .select({ state: testRuns.state })
    .from(testRuns)
    .where(eq(testRuns.id, runId))
    .for('no key update');
  // Runs are never deleted, so the row read in step 1 is still there.
  if (run!.state !== 'in_progress') throw ruleViolation(`Run is ${run!.state}: a finished run cannot be changed`);
}

async function finishRun(tx: Tx, runId: string, state: 'completed' | 'aborted'): Promise<TestRunDetail> {
  await tx
    .update(testRuns)
    // greatest(): finishedAt is never before startedAt (database check), even if startedAt came from another clock.
    .set({ state, finishedAt: sql`greatest(now(), ${testRuns.startedAt})` })
    .where(eq(testRuns.id, runId));
  return (await findRunDetail(tx, runId))!;
}

/** One run with its step results (GET /runs/:runId). 404 if missing. Readable in archived projects too. */
export async function getRun(db: DbOrTx, runId: string): Promise<TestRunDetail> {
  const run = await findRunDetail(db, runId);
  if (!run) throw notFound('Run');
  return run;
}

/** Every run of a test case, newest first (GET /test-cases/:testCaseId/runs). 404 if the test case is missing. */
export async function listTestCaseRuns(db: DbOrTx, testCaseId: string): Promise<TestRun[]> {
  const [testCase] = await db.select({ id: testCases.id }).from(testCases).where(eq(testCases.id, testCaseId));
  if (!testCase) throw notFound('Test case');
  return listRuns(db, eq(testRuns.testCaseId, testCaseId));
}

/**
 * Every run that counted for a requirement, newest first (GET /requirements/:requirementId/runs, FR-24).
 * Uses the links copied when each run started (test_run_requirements, Q6), so a run stays in the history
 * after its test is unlinked, and a test linked later does not bring in its older runs.
 */
export async function listRequirementRuns(db: DbOrTx, requirementId: string): Promise<TestRun[]> {
  const [requirement] = await db
    .select({ id: requirements.id })
    .from(requirements)
    .where(eq(requirements.id, requirementId));
  if (!requirement) throw notFound('Requirement');
  const runIds = db
    .select({ id: testRunRequirements.runId })
    .from(testRunRequirements)
    .where(eq(testRunRequirements.requirementId, requirementId));
  return listRuns(db, inArray(testRuns.id, runIds));
}

/** Every run tagged with a sprint, newest first (GET /sprints/:sprintId/runs, FR-24). 404 if the sprint is missing. */
export async function listSprintRuns(db: DbOrTx, sprintId: string): Promise<TestRun[]> {
  const [sprint] = await db.select({ id: sprints.id }).from(sprints).where(eq(sprints.id, sprintId));
  if (!sprint) throw notFound('Sprint');
  return listRuns(db, eq(testRuns.sprintId, sprintId));
}
