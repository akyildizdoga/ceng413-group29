import { useState } from 'react';
import { Link } from 'react-router';
import { useQueries } from '@tanstack/react-query';
import { REQUIREMENT_STATUS_LABELS, type RequirementStatus } from '@ripple/shared';
import { statusRefetchInterval, useStatusQuery } from '../../api/useStatusQuery';
import { projectPath } from '../../app/projectSections';
import { Card } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { projectsQuery } from '../projects/queries';
import { requirementsQuery } from '../requirements/queries';

const dots = {
  waiting: 'bg-blue-400',
  failed: 'bg-red-400',
  verified: 'bg-emerald-500',
  no_tests: 'bg-slate-400',
} satisfies Record<RequirementStatus, string>;

export function useDashboardRequirements(projectId?: string) {
  const projects = useStatusQuery({ ...projectsQuery(false), enabled: !projectId });
  const ids = projectId ? [projectId] : (projects.data ?? []).map((project) => project.id);
  const queries = useQueries({
    queries: ids.map((id) => ({
      ...requirementsQuery(id, { includeArchived: false }),
      refetchInterval: statusRefetchInterval,
      refetchIntervalInBackground: false,
    })),
  });
  // Avoid presenting a partial workspace as a complete status distribution.
  const failed = (!projectId && projects.isError) || queries.some((query) => query.isError);
  const pending = (!projectId && projects.isPending) || queries.some((query) => query.isPending);
  const items = failed || pending ? undefined : queries.flatMap((query) => query.data ?? []);
  return { items, failed, ids, projectsReady: Boolean(projectId) || projects.isSuccess };
}

export function RequirementStatusCard({
  projectId,
  summary,
}: {
  projectId: string | undefined;
  summary: ReturnType<typeof useDashboardRequirements>;
}) {
  const [expanded, setExpanded] = useState(false);
  const { items, failed } = summary;
  const counts: Record<RequirementStatus, number> = { waiting: 0, failed: 0, verified: 0, no_tests: 0 };
  for (const item of items ?? []) counts[item.status]++;
  const statuses = Object.keys(dots) as RequirementStatus[];
  const strokes = { waiting: '#60a5fa', failed: '#f87171', verified: '#10b981', no_tests: '#94a3b8' };
  return (
    <Card className="mt-5 p-5" aria-label="Requirement status">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-slate-900">Requirement status</h2>
          <p className="mt-1 text-xs text-slate-500">
            {projectId ? 'Current status for this project' : 'Current status across all projects'}
          </p>
        </div>
        {items && items.length > 0 && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
            className="shrink-0 text-xs font-semibold text-blue-700 hover:underline"
          >
            {expanded ? 'Show less' : 'View all'} <span aria-hidden="true">{expanded ? '↑' : '→'}</span>
          </button>
        )}
      </div>
      {failed ? (
        <p role="alert" className="my-8 text-sm text-red-700">
          Could not load all requirement statuses. Retrying…
        </p>
      ) : !items ? (
        <p role="status" className="my-8 text-sm text-slate-500">
          Loading requirement status…
        </p>
      ) : !items.length ? (
        <p className="my-8 text-sm text-slate-500">No active requirements yet.</p>
      ) : (
        <>
          <div className="my-7 flex flex-col items-center gap-6 sm:flex-row sm:px-4">
            <div className="relative grid size-36 shrink-0 place-items-center" aria-hidden="true">
              <svg className="absolute inset-0 -rotate-90" viewBox="0 0 100 100">
                {statuses.map((status, index) => {
                  const before = statuses.slice(0, index).reduce((sum, key) => sum + counts[key], 0);
                  return (
                    counts[status] > 0 && (
                      <circle
                        key={status}
                        cx="50"
                        cy="50"
                        r="43"
                        fill="none"
                        strokeWidth="10"
                        stroke={strokes[status]}
                        pathLength="100"
                        strokeDasharray={`${(100 * counts[status]) / items.length} 100`}
                        strokeDashoffset={(-100 * before) / items.length}
                      />
                    )
                  );
                })}
              </svg>
              <div className="text-center">
                <div className="text-3xl font-semibold">{items.length}</div>
                <div className="text-xs text-slate-500">Total</div>
              </div>
            </div>
            <dl className="w-full space-y-4">
              {statuses.map((status) => {
                const count = counts[status];
                if (status === 'no_tests' && !count) return null;
                return (
                  <div key={status} className="flex items-center justify-between gap-3 text-sm">
                    <dt className="flex items-center gap-2 text-slate-600">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${dots[status]}`} />
                      {REQUIREMENT_STATUS_LABELS[status]}
                    </dt>
                    <dd className="flex items-center text-right tabular-nums">
                      <span className="font-semibold">{count}</span>
                      <span className="w-14 text-xs text-slate-500">{Math.round((count * 100) / items.length)}%</span>
                    </dd>
                  </div>
                );
              })}
            </dl>
          </div>
          {expanded && (
            <ul className="mb-4 max-h-72 divide-y divide-slate-100 overflow-y-auto border-t border-slate-200">
              {items.map((item) => (
                <li key={item.id}>
                  <Link
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-3 text-sm hover:bg-slate-50"
                    to={projectPath(item.projectId, 'requirements') + '/' + item.id}
                  >
                    <span className="min-w-0 flex-1 break-words">
                      <span className="mr-2 font-medium text-blue-700">{item.key}</span>
                      {item.title}
                    </span>
                    <StatusBadge status={item.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      <p className="rounded-lg bg-slate-50 px-3 py-3 text-xs text-slate-500">Calculated from test execution results</p>
    </Card>
  );
}
