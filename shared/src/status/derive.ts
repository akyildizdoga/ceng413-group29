import type {
  RequirementStatus,
  RunOutcome,
  RunState,
  SprintHealth,
  StepOutcome,
  TestStatus,
} from '../contracts/enums.js';
import { REQUIREMENT_STATUSES } from '../contracts/enums.js';

// Derived statuses (FR-20, FR-21, FR-22). Pure functions: no database, no clock, no I/O.
// The server calls them whenever it returns a status, so a status can never be out of date.
// Owner: stream D. Every rule is covered by the table-driven tests in derive.test.ts.
//
// [I] = instructor rule, [P] = project decision (see docs/DATA_MODEL.md).

/**
 * Outcome of one run.
 * - aborted runs stay aborted                                  [P] E5
 * - any failed step -> failed, even before the run is finished [I] + [P] (immediately)
 * - completed and every step passed -> passed                  [I]
 * - otherwise -> in_progress
 */
export function deriveRunOutcome(state: RunState, stepOutcomes: readonly (StepOutcome | null)[]): RunOutcome {
  if (state === 'aborted') return 'aborted';
  if (stepOutcomes.includes('failed')) return 'failed';
  if (state === 'completed' && stepOutcomes.length > 0 && stepOutcomes.every((o) => o === 'passed')) {
    return 'passed';
  }
  // The server never completes a run with unrecorded steps, so a completed run always ends above.
  return 'in_progress';
}

/** The text of one step: a live test step, or a run's snapshot of it (step_results). */
export interface StepText {
  action: string;
  expectedResult: string;
}

/** True when both lists have the same steps, with the same text, in the same order. */
export function sameSteps(a: readonly StepText[], b: readonly StepText[]): boolean {
  return (
    a.length === b.length &&
    a.every((step, i) => step.action === b[i]!.action && step.expectedResult === b[i]!.expectedResult)
  );
}

export interface RunForStatus {
  /** ISO string or Date; only used to find the latest run. */
  startedAt: string | Date;
  outcome: RunOutcome;
  /** The run's step snapshot, ordered by position (step_results.action_snapshot / expected_snapshot). */
  steps: readonly StepText[];
}

/**
 * Status of a test case from all of its runs and its CURRENT steps (ordered by position).
 * 1. The latest run that was not aborted decides [P] E3, E5. No such run -> not_run.
 * 2. If the test's current steps differ from that run's snapshot (a step added, removed, edited or
 *    moved), the run no longer tested this test -> not_run [P] E6. "All steps passed" [I] must mean
 *    the current steps. Undoing the edit restores the run's result. History is not changed.
 */
export function deriveTestStatus(runs: readonly RunForStatus[], currentSteps: readonly StepText[]): TestStatus {
  let latest: RunForStatus | undefined;
  for (const run of runs) {
    if (run.outcome === 'aborted') continue;
    if (!latest || new Date(run.startedAt).getTime() > new Date(latest.startedAt).getTime()) latest = run;
  }
  if (!latest || latest.outcome === 'aborted') return 'not_run';
  if (!sameSteps(latest.steps, currentSteps)) return 'not_run';
  return latest.outcome;
}

/**
 * Status of a requirement from the statuses of its linked, NON-archived test cases
 * (the caller leaves archived tests out [P] E10). Checked in this order:
 * 1. no tests                -> no_tests  [P] E1 / Q11 (never Verified)
 * 2. any test failed         -> failed    [I]
 * 3. every test passed       -> verified  [I]
 * 4. otherwise               -> waiting   [I] "Waiting for Tests" (not run yet or in progress, Q10)
 */
export function deriveRequirementStatus(testStatuses: readonly TestStatus[]): RequirementStatus {
  if (testStatuses.length === 0) return 'no_tests';
  if (testStatuses.includes('failed')) return 'failed';
  if (testStatuses.every((s) => s === 'passed')) return 'verified';
  return 'waiting';
}

export interface SprintProgressResult {
  total: number;
  counts: Record<RequirementStatus, number>;
  /** Whole percent of requirements that are verified, rounded down. */
  verifiedPercent: number;
  health: SprintHealth;
}

/**
 * Progress and health of a sprint from the statuses of its NON-archived requirements [P].
 * The instructor only requires that sprint status updates immediately; the health names are ours.
 */
export function deriveSprintProgress(requirementStatuses: readonly RequirementStatus[]): SprintProgressResult {
  const counts = Object.fromEntries(REQUIREMENT_STATUSES.map((s) => [s, 0])) as Record<RequirementStatus, number>;
  for (const status of requirementStatuses) counts[status] += 1;

  const total = requirementStatuses.length;
  const verifiedPercent = total === 0 ? 0 : Math.floor((counts.verified * 100) / total);

  let health: SprintHealth;
  if (total === 0) health = 'empty';
  else if (counts.failed > 0) health = 'at_risk';
  else if (counts.verified === total) health = 'all_verified';
  else health = 'in_progress';

  return { total, counts, verifiedPercent, health };
}
