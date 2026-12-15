import { sql } from 'drizzle-orm';
import { check, foreignKey, index, integer, pgTable, primaryKey, text, unique, uuid } from 'drizzle-orm/pg-core';
import { notBlank, runStateEnum, stepOutcomeEnum, timestamps, timestamptz } from './common.js';
import { requirements } from './planning.js';
import { projects } from './projects.js';
import { sprints } from './sprints.js';
import { testCases, testSteps } from './test-design.js';

// Test runs (FR-18), step results (FR-19) and execution history (FR-24). Owner: stream D.
// Runs and step results are never deleted: they are the history that traceability relies on.
// Pass / fail is NOT stored: it is derived from the step results (shared/src/status).

export const testRuns = pgTable(
  'test_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'restrict' }),
    testCaseId: uuid('test_case_id').notNull(),
    /** Optional; set only to a sprint that is Active when the run starts (Q7, checked by the service). */
    sprintId: uuid('sprint_id'),
    state: runStateEnum('state').notNull().default('in_progress'),
    /** Free-text name until login exists (Q2). */
    executedBy: text('executed_by').notNull(),
    notes: text('notes').notNull().default(''),
    startedAt: timestamptz('started_at').notNull().defaultNow(),
    finishedAt: timestamptz('finished_at'),
    ...timestamps,
  },
  (t) => [
    foreignKey({
      name: 'test_runs_test_case_same_project_fk',
      columns: [t.testCaseId, t.projectId],
      foreignColumns: [testCases.id, testCases.projectId],
    }).onDelete('restrict'),
    // sprint_id may be NULL; then this key is not checked (standard SQL MATCH SIMPLE).
    foreignKey({
      name: 'test_runs_sprint_same_project_fk',
      columns: [t.sprintId, t.projectId],
      foreignColumns: [sprints.id, sprints.projectId],
    }).onDelete('restrict'),
    unique('test_runs_id_project_unique').on(t.id, t.projectId),
    // "Latest run of a test" lookups, history per test / sprint / project.
    index('test_runs_test_case_started_idx').on(t.testCaseId, t.startedAt),
    index('test_runs_sprint_idx').on(t.sprintId),
    index('test_runs_project_started_idx').on(t.projectId, t.startedAt),
    check('test_runs_executed_by_not_blank', notBlank(t.executedBy)),
    check('test_runs_finished_iff_not_in_progress', sql`(${t.state} = 'in_progress') = (${t.finishedAt} IS NULL)`),
    check('test_runs_finished_after_start', sql`${t.finishedAt} IS NULL OR ${t.finishedAt} >= ${t.startedAt}`),
  ],
);

/**
 * Which requirements the test was linked to when the run STARTED (copied from requirement_tests).
 * This keeps per-requirement history correct after links change (Q6: historical traceability).
 */
export const testRunRequirements = pgTable(
  'test_run_requirements',
  {
    projectId: uuid('project_id').notNull(),
    runId: uuid('run_id').notNull(),
    requirementId: uuid('requirement_id').notNull(),
  },
  (t) => [
    primaryKey({ name: 'test_run_requirements_pk', columns: [t.runId, t.requirementId] }),
    foreignKey({
      name: 'test_run_requirements_run_same_project_fk',
      columns: [t.runId, t.projectId],
      foreignColumns: [testRuns.id, testRuns.projectId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'test_run_requirements_requirement_same_project_fk',
      columns: [t.requirementId, t.projectId],
      foreignColumns: [requirements.id, requirements.projectId],
    }).onDelete('restrict'),
    index('test_run_requirements_requirement_idx').on(t.requirementId),
  ],
);

/**
 * One row per step of the test, created when the run starts, with a snapshot of the step text,
 * so history stays accurate after steps are edited or deleted (E6, snapshot part).
 */
export const stepResults = pgTable(
  'step_results',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    runId: uuid('run_id')
      .notNull()
      .references(() => testRuns.id, { onDelete: 'cascade' }),
    /** The live step; set to NULL if that step is deleted later. */
    stepId: uuid('step_id').references(() => testSteps.id, { onDelete: 'set null' }),
    position: integer('position').notNull(),
    actionSnapshot: text('action_snapshot').notNull(),
    expectedSnapshot: text('expected_snapshot').notNull(),
    /** NULL until the step is recorded. */
    outcome: stepOutcomeEnum('outcome'),
    actualResult: text('actual_result').notNull().default(''),
    comment: text('comment').notNull().default(''),
    recordedBy: text('recorded_by'),
    recordedAt: timestamptz('recorded_at'),
    ...timestamps,
  },
  (t) => [
    unique('step_results_run_position_unique').on(t.runId, t.position),
    index('step_results_step_idx').on(t.stepId),
    // Outcome, who and when are recorded together. coalesce: btrim(NULL) <> '' is NULL, and a
    // CHECK that evaluates to NULL passes, so a missing recorded_by would otherwise be accepted.
    check(
      'step_results_recorded_together',
      sql`(${t.outcome} IS NULL AND ${t.recordedAt} IS NULL AND ${t.recordedBy} IS NULL)
        OR (${t.outcome} IS NOT NULL AND ${t.recordedAt} IS NOT NULL AND coalesce(btrim(${t.recordedBy}), '') <> '')`,
    ),
    // A failed step must say what actually happened (E16).
    check(
      'step_results_failed_needs_actual_result',
      sql`${t.outcome} IS DISTINCT FROM 'failed' OR btrim(${t.actualResult}) <> ''`,
    ),
  ],
);
