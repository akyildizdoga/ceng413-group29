import { useState } from 'react';
import { Link } from 'react-router';
import { PRIORITIES, REQUIREMENT_STATUS_LABELS, type Epic, type RequirementWithStatus } from '@ripple/shared';
import { PriorityBadge } from '../../components/ui/PriorityBadge';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../components/ui/formatDateTime';

const columns = ['Key', 'Requirement', 'Priority', 'Status', 'Epic', 'Updated'] as const;
type Column = (typeof columns)[number];

export function RequirementTable({ items, epics }: { items: RequirementWithStatus[]; epics: Epic[] }) {
  const [sort, setSort] = useState<{ column: Column; ascending: boolean }>({ column: 'Key', ascending: true });
  const names = new Map(epics.map((e) => [e.id, e.title]));
  function value(row: RequirementWithStatus) {
    switch (sort.column) {
      case 'Key':
        return row.key;
      case 'Requirement':
        return row.title;
      case 'Priority':
        return String(PRIORITIES.indexOf(row.priority));
      case 'Status':
        return REQUIREMENT_STATUS_LABELS[row.status];
      case 'Epic':
        return names.get(row.epicId) ?? '';
      case 'Updated':
        return row.updatedAt;
    }
  }
  const ordered = [...items].sort(
    (a, b) => value(a).localeCompare(value(b), undefined, { numeric: true }) * (sort.ascending ? 1 : -1),
  );
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full whitespace-nowrap text-left text-sm">
        <thead className="bg-slate-100 text-xs text-slate-600">
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                aria-sort={sort.column === column ? (sort.ascending ? 'ascending' : 'descending') : 'none'}
              >
                <button
                  className="w-full px-4 py-3 text-left"
                  onClick={() => setSort({ column, ascending: column !== sort.column || !sort.ascending })}
                >
                  {column} <span aria-hidden="true">{sort.column === column ? (sort.ascending ? '↑' : '↓') : '↕'}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {ordered.map((row) => (
            <tr key={row.id} className="relative hover:bg-blue-50">
              <td className="px-4 py-4 font-medium text-blue-700">
                <Link
                  className="after:absolute after:inset-0"
                  to={`/projects/${row.projectId}/requirements/${row.id}`}
                  aria-label={row.key + ' ' + row.title}
                >
                  {row.key}
                </Link>
              </td>
              <td className="max-w-72 truncate px-4 font-medium">
                {row.title}
                {row.archivedAt && ' (Archived)'}
              </td>
              <td className="px-4">
                <PriorityBadge priority={row.priority} />
              </td>
              <td className="px-4">
                <StatusBadge status={row.status} />
              </td>
              <td className="max-w-48 truncate px-4">{names.get(row.epicId) ?? '—'}</td>
              <td className="px-4 text-xs text-slate-500">{formatDateTime(row.updatedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
