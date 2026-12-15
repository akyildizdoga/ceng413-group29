import { z } from 'zod';

// Single source of truth for every enum. The server's Postgres enums (server/src/db/schema/enums.ts)
// are built from these arrays, so the database and the API can never disagree.

/** Epic, requirement and test case priority (FR-04). */
export const PRIORITIES = ['critical', 'high', 'medium', 'low'] as const;
export const prioritySchema = z.enum(PRIORITIES);
export type Priority = z.infer<typeof prioritySchema>;

/** Sprint lifecycle: planned -> active -> completed (FR-17). Stored. */
export const SPRINT_STATES = ['planned', 'active', 'completed'] as const;
export const sprintStateSchema = z.enum(SPRINT_STATES);
export type SprintState = z.infer<typeof sprintStateSchema>;

/** Lifecycle of one test run (FR-18). Stored. Pass/fail is derived from the step results, never stored. */
export const RUN_STATES = ['in_progress', 'completed', 'aborted'] as const;
export const runStateSchema = z.enum(RUN_STATES);
export type RunState = z.infer<typeof runStateSchema>;

/** Result of one step in a run (FR-19). Pass / fail only (design decision Q9). Stored. */
export const STEP_OUTCOMES = ['passed', 'failed'] as const;
export const stepOutcomeSchema = z.enum(STEP_OUTCOMES);
export type StepOutcome = z.infer<typeof stepOutcomeSchema>;

// ---- Derived values: computed by shared/src/status, never stored in the database. ----

/** Outcome of one run, derived from its state and step results. */
export const RUN_OUTCOMES = ['in_progress', 'passed', 'failed', 'aborted'] as const;
export const runOutcomeSchema = z.enum(RUN_OUTCOMES);
export type RunOutcome = z.infer<typeof runOutcomeSchema>;

/** Status of a test case (FR-20), from its latest run that was not aborted. */
export const TEST_STATUSES = ['not_run', 'in_progress', 'passed', 'failed'] as const;
export const testStatusSchema = z.enum(TEST_STATUSES);
export type TestStatus = z.infer<typeof testStatusSchema>;

/** Status of a requirement (FR-21), from its linked, non-archived tests. */
export const REQUIREMENT_STATUSES = ['no_tests', 'waiting', 'failed', 'verified'] as const;
export const requirementStatusSchema = z.enum(REQUIREMENT_STATUSES);
export type RequirementStatus = z.infer<typeof requirementStatusSchema>;

/** Overall health of a sprint (FR-22), from its requirements. */
export const SPRINT_HEALTHS = ['empty', 'in_progress', 'at_risk', 'all_verified'] as const;
export const sprintHealthSchema = z.enum(SPRINT_HEALTHS);
export type SprintHealth = z.infer<typeof sprintHealthSchema>;

/** Labels shown in the UI. "Verified", "Failed" and "Waiting for Tests" are the instructor's wording [I]. */
export const REQUIREMENT_STATUS_LABELS: Record<RequirementStatus, string> = {
  no_tests: 'No Tests',
  waiting: 'Waiting for Tests',
  failed: 'Failed',
  verified: 'Verified',
};

export const TEST_STATUS_LABELS: Record<TestStatus, string> = {
  not_run: 'Not Run',
  in_progress: 'In Progress',
  passed: 'Passed',
  failed: 'Failed',
};
