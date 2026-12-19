import type { SprintState } from '@ripple/shared';

// Sprint lifecycle badge (FR-17). Owner: stream A. Requirement and test statuses use the shared StatusBadge.

export const SPRINT_STATE_LABELS: Record<SprintState, string> = {
  planned: 'Planned',
  active: 'Active',
  completed: 'Completed',
};

const tones: Record<SprintState, string> = {
  planned: 'bg-slate-100 text-slate-700',
  active: 'bg-blue-50 text-blue-700',
  completed: 'bg-emerald-50 text-emerald-700',
};

export function SprintStateBadge({ state }: { state: SprintState }) {
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tones[state]}`}>{SPRINT_STATE_LABELS[state]}</span>
  );
}

/** Calendar dates as stored (YYYY-MM-DD), shown without time-zone shifts. */
export function formatSprintDates(startDate: string, endDate: string): string {
  return `${startDate} – ${endDate}`;
}
