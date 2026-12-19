import { REQUIREMENT_STATUS_LABELS, TEST_STATUS_LABELS, type RequirementStatus, type TestStatus } from '@ripple/shared';

type StatusBadgeProps = {
  status: RequirementStatus | TestStatus;
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const requirementLabel = REQUIREMENT_STATUS_LABELS[status as RequirementStatus];
  const label = requirementLabel ?? TEST_STATUS_LABELS[status as TestStatus];
  const tone =
    status === 'verified' || status === 'passed'
      ? 'bg-emerald-50 text-emerald-700'
      : status === 'failed'
        ? 'bg-red-50 text-red-700'
        : 'bg-amber-50 text-amber-700';

  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tone}`}>{label}</span>;
}
