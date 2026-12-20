import { useState } from 'react';
import { Link } from 'react-router';
import {
  PRIORITIES,
  REQUIREMENT_STATUS_LABELS,
  type Epic,
  type Project,
  type Sprint,
  type RequirementWithStatus,
} from '@ripple/shared';
import { PriorityBadge } from '../../components/ui/PriorityBadge';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useQueries } from '@tanstack/react-query';
import { sprintRequirementsQuery } from '../sprints/queries';
import { linkedTestCountQuery } from './queries';

const columns = [
  'Project Name',
  'Project ID',
  'Requirement ID',
  'Requirement',
  'Epic',
  'Sprint',
  'Priority',
  'Linked tests',
  'Status',
] as const;
type Column = (typeof columns)[number];

export function RequirementTable({
  items,
  epics,
  projectId,
  projectName,
  projectKey,
  projects,
  sprints,
  selectedSprint,
  empty = 'No requirements match.',
}: {
  empty?: string;
  projectId?: string;
  projectName?: string;
  projectKey?: string;
  projects?: Project[];
  sprints: Sprint[];
  selectedSprint?: string;
  items: RequirementWithStatus[];
  epics: Epic[];
}) {
  const [sort, setSort] = useState<{ column: Column; ascending: boolean }>({
    column: 'Requirement ID',
    ascending: true,
  });
  const names = new Map(epics.map((e) => [e.id, e.title]));
  const projectNames = new Map(projects?.map((project) => [project.id, project]) ?? []);
  // A requirement may have several completed sprints but only one open membership.
  const open = sprints.filter((s) => (!projectId || s.projectId === projectId) && s.state !== 'completed');
  const memberships = useQueries({
    queries: selectedSprint || !items.length ? [] : open.map((s) => sprintRequirementsQuery(s.projectId, s.id)),
  });
  const sprintNames = new Map<string, string>();
  memberships.forEach((query, i) => query.data?.forEach((row) => sprintNames.set(row.id, open[i]!.name)));
  const selected = sprints.find((s) => s.id === selectedSprint);
  const fallback = memberships.some((q) => q.isError)
    ? 'Unavailable'
    : memberships.some((q) => q.isPending)
      ? '…'
      : '—';
  const sprintName = (row: RequirementWithStatus) => selected?.name ?? sprintNames.get(row.id) ?? fallback;
  const linked = items.filter((row) => row.status !== 'no_tests');
  const counts = useQueries({ queries: linked.map((row) => linkedTestCountQuery(row.projectId, row.id)) });
  const byId = new Map(linked.map((row, i) => [row.id, counts[i]!]));
  function count(row: RequirementWithStatus) {
    return row.status === 'no_tests' ? 0 : byId.get(row.id)?.data;
  }
  function value(row: RequirementWithStatus) {
    switch (sort.column) {
      case 'Project Name':
        return projectNames.get(row.projectId)?.name ?? projectName ?? '';
      case 'Project ID':
        return projectNames.get(row.projectId)?.id ?? row.projectId;
      case 'Requirement ID':
        return row.key;
      case 'Requirement':
        return row.title;
      case 'Sprint':
        return sprintName(row);
      case 'Priority':
        return String(PRIORITIES.indexOf(row.priority));
      case 'Status':
        return REQUIREMENT_STATUS_LABELS[row.status];
      case 'Epic':
        return names.get(row.epicId) ?? '';
      case 'Linked tests':
        return String(count(row) ?? '');
    }
  }
  const ordered = [...items].sort(
    (a, b) => value(a).localeCompare(value(b), undefined, { numeric: true }) * (sort.ascending ? 1 : -1),
  );
  return (
    <div className="overflow-x-auto">
      <table aria-label="Requirements" className="w-full whitespace-nowrap text-left text-sm">
        <thead className="bg-slate-50 text-xs text-slate-600 dark:bg-slate-950 dark:text-slate-300">
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                aria-sort={sort.column === column ? (sort.ascending ? 'ascending' : 'descending') : 'none'}
              >
                <button
                  className={`w-full px-3 py-3 uppercase tracking-wide ${column === 'Linked tests' ? 'text-right' : 'text-left'}`}
                  onClick={() => setSort({ column, ascending: column !== sort.column || !sort.ascending })}
                >
                  {column} <span aria-hidden="true">{sort.column === column ? (sort.ascending ? '↑' : '↓') : '↕'}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {!ordered.length && (
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-slate-500 dark:text-slate-400">
                {empty}
              </td>
            </tr>
          )}
          {ordered.map((row) => (
            <tr key={row.id} className="relative hover:bg-blue-50 dark:hover:bg-slate-800/60">
              <td className="px-3 py-4 font-medium text-slate-700 dark:text-slate-200">
                {projectNames.get(row.projectId)?.name ?? projectName ?? '—'}
                {(projectNames.get(row.projectId)?.key ?? projectKey) && (
                  <div className="mt-1 text-xs font-normal text-slate-500 dark:text-slate-400">
                    {projectNames.get(row.projectId)?.key ?? projectKey}
                  </div>
                )}
              </td>
              <td className="px-3 py-4 font-mono text-xs text-slate-500 dark:text-slate-400">{row.projectId}</td>
              <td className="px-3 py-4 font-medium text-blue-700 dark:text-blue-300">
                <Link
                  className="after:absolute after:inset-0"
                  to={`/projects/${row.projectId}/requirements/${row.id}`}
                  aria-label={row.key + ' ' + row.title}
                >
                  {row.key}
                </Link>
              </td>
              <td className="min-w-40 max-w-72 whitespace-normal break-words px-3 py-3 font-medium">
                {row.title}
                {row.description && (
                  <p className="mt-1 line-clamp-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                    {row.description}
                  </p>
                )}
                {row.archivedAt && ' (Archived)'}
              </td>
              <td className="max-w-48 whitespace-normal break-words px-3 text-slate-600 dark:text-slate-300">
                {names.get(row.epicId) ?? '—'}
              </td>
              <td className="max-w-36 whitespace-normal break-words px-3 text-slate-600 dark:text-slate-300">
                {sprintName(row)}
              </td>
              <td className="px-3">
                <PriorityBadge priority={row.priority} />
              </td>
              <td className="px-3 text-right font-semibold tabular-nums">
                {count(row) ??
                  (byId.get(row.id)?.isError ? (
                    <span title="Linked tests unavailable" aria-label="Linked tests unavailable">
                      —
                    </span>
                  ) : (
                    <span aria-label="Loading linked tests">…</span>
                  ))}
              </td>
              <td className="px-3">
                <StatusBadge status={row.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
