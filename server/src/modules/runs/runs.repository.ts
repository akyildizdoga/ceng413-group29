import { asc, desc, eq, inArray, type SQL } from 'drizzle-orm';
import { deriveRunOutcome, type StepOutcome, type StepResult, type TestRun, type TestRunDetail } from '@ripple/shared';
import type { DbOrTx } from '../../db/client.js';
import { stepResults, testRunRequirements, testRuns } from '../../db/schema/index.js';

// Read side of test runs (FR-18, FR-24). Owner: stream D.
// Turns rows into the shared API shapes (shared/src/contracts/runs.ts). A run's outcome is derived
// from its step results with deriveRunOutcome on every read, never stored. The step texts and the
// requirement ids are the copies taken when the run started (Q6), so later edits do not change them.

type RunRow = typeof testRuns.$inferSelect;
type StepResultRow = typeof stepResults.$inferSelect;

/** The runs matching `where`, newest first, each with its outcome and run-time requirement ids. 3 queries. */
export async function listRuns(db: DbOrTx, where: SQL): Promise<TestRun[]> {
  // id as a tie-breaker keeps the order stable if two runs started at the same instant.
  const runs = await db.select().from(testRuns).where(where).orderBy(desc(testRuns.startedAt), desc(testRuns.id));
  if (runs.length === 0) return [];
  const runIds = runs.map((run) => run.id);

  const outcomeRows = await db
    .select({ runId: stepResults.runId, outcome: stepResults.outcome })
    .from(stepResults)
    .where(inArray(stepResults.runId, runIds));
  const outcomesByRun = new Map<string, (StepOutcome | null)[]>();
  for (const row of outcomeRows) outcomesByRun.set(row.runId, [...(outcomesByRun.get(row.runId) ?? []), row.outcome]);

  const requirementIds = await loadRequirementIds(db, runIds);
  return runs.map((run) => toTestRun(run, outcomesByRun.get(run.id) ?? [], requirementIds.get(run.id) ?? []));
}

/** One run with all of its step results in position order; undefined if there is no such run. 3 queries. */
export async function findRunDetail(db: DbOrTx, runId: string): Promise<TestRunDetail | undefined> {
  const [run] = await db.select().from(testRuns).where(eq(testRuns.id, runId));
  if (!run) return undefined;
  const steps = await db
    .select()
    .from(stepResults)
    .where(eq(stepResults.runId, runId))
    .orderBy(asc(stepResults.position));
  const requirementIds = await loadRequirementIds(db, [runId]);
  return {
    ...toTestRun(
      run,
      steps.map((step) => step.outcome),
      requirementIds.get(runId) ?? [],
    ),
    steps: steps.map(toStepResult),
  };
}

/** Requirement ids each run was linked to when it started (test_run_requirements), sorted. */
async function loadRequirementIds(db: DbOrTx, runIds: string[]): Promise<Map<string, string[]>> {
  const rows = await db
    .select({ runId: testRunRequirements.runId, requirementId: testRunRequirements.requirementId })
    .from(testRunRequirements)
    .where(inArray(testRunRequirements.runId, runIds))
    .orderBy(asc(testRunRequirements.requirementId));
  const byRun = new Map<string, string[]>();
  for (const row of rows) byRun.set(row.runId, [...(byRun.get(row.runId) ?? []), row.requirementId]);
  return byRun;
}

function toTestRun(run: RunRow, stepOutcomes: (StepOutcome | null)[], requirementIds: string[]): TestRun {
  return {
    id: run.id,
    projectId: run.projectId,
    testCaseId: run.testCaseId,
    sprintId: run.sprintId,
    state: run.state,
    outcome: deriveRunOutcome(run.state, stepOutcomes),
    executedBy: run.executedBy,
    notes: run.notes,
    startedAt: run.startedAt.toISOString(),
    finishedAt: run.finishedAt?.toISOString() ?? null,
    requirementIds,
    createdAt: run.createdAt.toISOString(),
    updatedAt: run.updatedAt.toISOString(),
  };
}

function toStepResult(step: StepResultRow): StepResult {
  return {
    id: step.id,
    runId: step.runId,
    stepId: step.stepId,
    position: step.position,
    actionSnapshot: step.actionSnapshot,
    expectedSnapshot: step.expectedSnapshot,
    outcome: step.outcome,
    actualResult: step.actualResult,
    comment: step.comment,
    recordedBy: step.recordedBy,
    recordedAt: step.recordedAt?.toISOString() ?? null,
  };
}
