import { and, asc, eq } from 'drizzle-orm';
import type { StartRunInput, TestRun, TestRunDetail } from '@ripple/shared';
import type { Db, DbOrTx } from '../../db/client.js';
import { assertProjectWritable } from '../../db/helpers.js';
import {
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

// Test runs: start a run (FR-18) and read runs (FR-18, FR-24). Owner: stream D.
// Runs and step results are never deleted, and a finished run is never edited (FR-24).
// Writes follow the locking protocol in docs/INVARIANTS.md 22-25: project -> test case -> sprint.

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
