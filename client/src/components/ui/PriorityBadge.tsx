import type { Priority } from '@ripple/shared';

export function PriorityBadge({ priority }: { priority: Priority }) {
  const tones: Record<Priority, string> = {
    critical: 'bg-red-50 text-red-700',
    high: 'bg-amber-50 text-amber-700',
    medium: 'bg-blue-50 text-blue-700',
    low: 'bg-slate-100 text-slate-600',
  };
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tones[priority]}`}>{priority}</span>;
}
