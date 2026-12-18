import { randomBytes } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import type { Priority, RunState, SprintState, StepOutcome } from '@ripple/shared';
import type { DbOrTx } from '../db/client.js';
import {
  acceptanceCriteria,
  epics,
  projects,
  requirementTests,
  requirements,
  sprintRequirements,
  sprints,
  stepResults,
  testCases,
  testRunRequirements,
  testRuns,
  testSteps,
} from '../db/schema/index.js';

// Test data builders for every stream. They insert rows DIRECTLY (no services, no HTTP), so a stream
// can test its module before the other streams' APIs exist. Each builder takes only what a test
// usually cares about and fills in the rest; the returned value is the inserted row.
//
// Keys made here contain an "X" (e.g. P1A2B3C-REQ-X4), so they never clash with keys from nextKey().

let seq = 0;
const nextSeq = () => ++seq;

export type ProjectRow = typeof projects.$inferSelect;
export type EpicRow = typeof epics.$inferSelect;
export type RequirementRow = typeof requirements.$inferSelect;
export type CriterionRow = typeof acceptanceCriteria.$inferSelect;
export type TestCaseRow = typeof testCases.$inferSelect;
export type TestStepRow = typeof testSteps.$inferSelect;
export type SprintRow = typeof sprints.$inferSelect;
export type TestRunRow = typeof testRuns.$inferSelect;

export async function insertProject(db: DbOrTx, values: { name?: string; archived?: boolean } = {}) {
  // Random, valid project key (an upper-case letter + 6 hex digits): unique across test files.
  const key = `P${randomBytes(3).toString('hex').toUpperCase()}`;
  const [row] = await db
    .insert(projects)
    .values({ key, name: values.name ?? 'Project', archivedAt: values.archived ? new Date() : null })
    .returning();
  return row!;
}

/** Appended at the end of the project's epics unless `position` is given. */
export async function insertEpic(
  db: DbOrTx,
  project: ProjectRow,
  values: { title?: string; priority?: Priority; position?: number; archived?: boolean } = {},
) {
  const [row] = await db
    .insert(epics)
    .values({
      projectId: project.id,
      key: `${project.key}-EP-X${nextSeq()}`,
      title: values.title ?? 'Epic',
      priority: values.priority ?? 'medium',
      position:
        values.position ?? sql`(SELECT coalesce(max(position), 0) + 1 FROM epics WHERE project_id = ${project.id})`,
      archivedAt: values.archived ? new Date() : null,
    })
    .returning();
  return row!;
}

export async function insertRequirement(
  db: DbOrTx,
  epic: EpicRow,
  values: { title?: string; priority?: Priority; archived?: boolean } = {},
) {
  const project = await projectOf(db, epic.projectId);
  const [row] = await db
    .insert(requirements)
    .values({
      projectId: epic.projectId,
      epicId: epic.id,
      key: `${project.key}-REQ-X${nextSeq()}`,
      title: values.title ?? 'Requirement',
      priority: values.priority ?? 'medium',
      archivedAt: values.archived ? new Date() : null,
    })
    .returning();
  return row!;
}

/** Appended at the end of the requirement's criteria unless `position` is given. */
export async function insertCriterion(
  db: DbOrTx,
  requirement: RequirementRow,
  values: { text?: string; position?: number } = {},
) {
  const [row] = await db
    .insert(acceptanceCriteria)
    .values({
      requirementId: requirement.id,
      text: values.text ?? 'Criterion',
      position:
        values.position ??
        sql`(SELECT coalesce(max(position), 0) + 1 FROM acceptance_criteria WHERE requirement_id = ${requirement.id})`,
    })
    .returning();
  return row!;
}

export interface StepInput {
  action: string;
  expectedResult: string;
}

/**
 * A test case with its steps at positions 1..n. `steps` is a number (that many generated steps)
 * or the step texts. Returns the test case and its steps in order.
 */
export async function insertTestCase(
  db: DbOrTx,
  project: ProjectRow,
  values: { title?: string; priority?: Priority; archived?: boolean; steps?: number | StepInput[] } = {},
) {
  const [testCase] = await db
    .insert(testCases)
    .values({
      projectId: project.id,
      key: `${project.key}-TC-X${nextSeq()}`,
      title: values.title ?? 'Test case',
      priority: values.priority ?? 'medium',
      archivedAt: values.archived ? new Date() : null,
    })
    .returning();

  const stepTexts =
    typeof values.steps === 'number' || values.steps === undefined
      ? Array.from({ length: values.steps ?? 2 }, (_, i) => ({
          action: `Action ${i + 1}`,
          expectedResult: `Expected ${i + 1}`,
        }))
      : values.steps;
  const steps =
    stepTexts.length === 0
      ? []
      : await db
          .insert(testSteps)
          .values(stepTexts.map((s, i) => ({ testCaseId: testCase!.id, position: i + 1, ...s })))
          .returning();
  steps.sort((a, b) => a.position - b.position);
  return { testCase: testCase!, steps };
}

/** Current requirement <-> test case link (requirement_tests). */
export async function insertLink(db: DbOrTx, requirement: RequirementRow, testCase: TestCaseRow) {
  await db
    .insert(requirementTests)
    .values({ projectId: requirement.projectId, requirementId: requirement.id, testCaseId: testCase.id });
}

/** A sprint in any state, with timestamps that satisfy the database check for that state. */
export async function insertSprint(
  db: DbOrTx,
  project: ProjectRow,
  values: { name?: string; state?: SprintState; startDate?: string; endDate?: string } = {},
) {
  const state = values.state ?? 'planned';
  const now = new Date();
  const [row] = await db
    .insert(sprints)
    .values({
      projectId: project.id,
      name: values.name ?? 'Sprint',
      startDate: values.startDate ?? '2026-12-14',
      endDate: values.endDate ?? '2026-12-27',
      state,
      startedAt: state === 'planned' ? null : now,
      completedAt: state === 'completed' ? now : null,
    })
    .returning();
  return row!;
}

/**
 * Puts a requirement in a sprint. Works only while the sprint is not Completed (the database refuses
 * otherwise, see E12 in docs/DATA_MODEL.md): to build a Completed sprint with members, add them first,
 * then complete it with completeSprint().
 */
export async function insertMembership(db: DbOrTx, sprint: SprintRow, requirement: RequirementRow) {
  await db
    .insert(sprintRequirements)
    .values({ projectId: sprint.projectId, sprintId: sprint.id, requirementId: requirement.id });
}

/** Marks a sprint Completed directly (no service rules); its memberships follow automatically. */
export async function completeSprint(db: DbOrTx, sprint: SprintRow) {
  const [row] = await db
    .update(sprints)
    .set({ state: 'completed', startedAt: sprint.startedAt ?? new Date(), completedAt: new Date() })
    .where(eq(sprints.id, sprint.id))
    .returning();
  return row!;
}

/**
 * A run of a test case with one step result per given step (snapshot of the step text).
 * - `outcomes[i]` is the result of step i (null = not recorded yet); default: all passed.
 * - `state` defaults to completed when every step has an outcome, otherwise in_progress.
 * - `requirementIds` defaults to the test's current links, as the real run service copies them.
 */
export async function insertRun(
  db: DbOrTx,
  testCase: TestCaseRow,
  steps: readonly TestStepRow[],
  values: {
    outcomes?: (StepOutcome | null)[];
    state?: RunState;
    sprint?: SprintRow;
    requirementIds?: string[];
    startedAt?: Date;
  } = {},
) {
  const outcomes = values.outcomes ?? steps.map((): StepOutcome => 'passed');
  const state = values.state ?? (outcomes.every((o) => o !== null) ? 'completed' : 'in_progress');
  const startedAt = values.startedAt ?? new Date();

  const [run] = await db
    .insert(testRuns)
    .values({
      projectId: testCase.projectId,
      testCaseId: testCase.id,
      sprintId: values.sprint?.id ?? null,
      state,
      executedBy: 'Tester',
      startedAt,
      finishedAt: state === 'in_progress' ? null : startedAt,
    })
    .returning();

  if (steps.length > 0) {
    await db.insert(stepResults).values(
      steps.map((step, i) => {
        const outcome = outcomes[i] ?? null;
        return {
          runId: run!.id,
          stepId: step.id,
          position: step.position,
          actionSnapshot: step.action,
          expectedSnapshot: step.expectedResult,
          outcome,
          actualResult: outcome === 'failed' ? 'Did not work' : '',
          recordedBy: outcome ? 'Tester' : null,
          recordedAt: outcome ? startedAt : null,
        };
      }),
    );
  }

  const requirementIds =
    values.requirementIds ??
    (
      await db
        .select({ id: requirementTests.requirementId })
        .from(requirementTests)
        .where(eq(requirementTests.testCaseId, testCase.id))
    ).map((r) => r.id);
  if (requirementIds.length > 0) {
    await db
      .insert(testRunRequirements)
      .values(
        requirementIds.map((requirementId) => ({ projectId: testCase.projectId, runId: run!.id, requirementId })),
      );
  }
  return run!;
}

async function projectOf(db: DbOrTx, projectId: string): Promise<ProjectRow> {
  const [row] = await db.select().from(projects).where(eq(projects.id, projectId));
  return row!;
}
