import type { RunOutcome, StepOutcome } from '@ripple/shared';

// Outcome of a run or of one step (FR-19, FR-24). Owner: stream D.

const OUTCOME_LABELS: Record<RunOutcome, string> = {
  in_progress: 'In progress',
  passed: 'Passed',
  failed: 'Failed',
  aborted: 'Aborted',
};
const OUTCOME_TONES: Record<RunOutcome, string> = {
  in_progress: 'bg-amber-50 text-amber-700',
  passed: 'bg-emerald-50 text-emerald-700',
  failed: 'bg-red-50 text-red-700',
  aborted: 'bg-slate-100 text-slate-600',
};

export function OutcomeBadge({ outcome }: { outcome: RunOutcome | StepOutcome }) {
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${OUTCOME_TONES[outcome]}`}>
      {OUTCOME_LABELS[outcome]}
    </span>
  );
}
