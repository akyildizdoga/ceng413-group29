import { useQuery } from '@tanstack/react-query';
import { epicsQuery } from '../epics/queries';
import { useRequirements } from '../requirements/queries';

export function ProjectMetrics({ id }: { id: string }) {
  const epics = useQuery(epicsQuery(id, false));
  const requirements = useRequirements(id, { includeArchived: false });
  const total = requirements.data?.length;
  const verified = requirements.data?.filter((r) => r.status === 'verified').length;
  const percentage = total && verified !== undefined ? Math.round((100 * verified) / total) : 0;
  return (
    <div className="my-4 space-y-2 text-xs text-slate-500 dark:text-slate-400">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          {epics.data?.length ?? '—'} {epics.data?.length === 1 ? 'epic' : 'epics'} · {total ?? '—'}{' '}
          {total === 1 ? 'requirement' : 'requirements'}
        </span>
        {total ? <span className="font-medium text-slate-700 dark:text-slate-200">{percentage}% verified</span> : null}
      </div>
      {total ? (
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div className="h-full rounded-full bg-emerald-500" style={{ width: percentage + '%' }} />
        </div>
      ) : null}
    </div>
  );
}
