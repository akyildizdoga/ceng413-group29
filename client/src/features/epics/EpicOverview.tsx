import { Link } from 'react-router';
import { PRIORITIES, TITLE_MAX, type Epic, type RequirementWithStatus } from '@ripple/shared';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { CountedField } from '../../components/ui/CountedField';
import { PriorityBadge } from '../../components/ui/PriorityBadge';
import { formatDateTime } from '../../components/ui/formatDateTime';

export const initialEpicFilters = { search: '', priority: '', progress: '', includeArchived: false };
type Filters = typeof initialEpicFilters;
const stages = ['Open', 'In progress', 'Completed'] as const;

export function EpicFilters({ value, change }: { value: Filters; change: (next: Filters) => void }) {
  const select =
    'min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';
  return (
    <Card className="mb-5 grid gap-3 p-4 text-xs font-semibold text-slate-600 dark:text-slate-300 sm:grid-cols-2 xl:grid-cols-[2fr_1fr_1fr_auto_auto] xl:items-end">
      <div className="grid min-w-0 gap-2 sm:col-span-2 xl:col-span-1">
        Search epics
        <CountedField
          label="Search epics"
          placeholder="ID, title or description"
          maxLength={TITLE_MAX}
          value={value.search}
          onChange={(e) => change({ ...value, search: e.target.value })}
        />
      </div>
      <label className="grid gap-2">
        Priority
        <select
          className={select}
          value={value.priority}
          onChange={(e) => change({ ...value, priority: e.target.value })}
        >
          <option value="">All priorities</option>
          {PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p.charAt(0).toUpperCase() + p.slice(1)}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-2">
        Verification
        <select
          className={select}
          value={value.progress}
          onChange={(e) => change({ ...value, progress: e.target.value })}
        >
          <option value="">All stages</option>
          {stages.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 py-2 text-sm font-normal">
        <input
          type="checkbox"
          checked={value.includeArchived}
          onChange={(e) => change({ ...value, includeArchived: e.target.checked })}
        />
        Include archived
      </label>
      <Button
        variant="secondary"
        disabled={!Object.values(value).some(Boolean)}
        onClick={() => change(initialEpicFilters)}
      >
        Clear filters
      </Button>
    </Card>
  );
}

// Verification summarizes active requirements only. It never changes the epic's archive state.
export function epicRows(epics: Epic[], requirements: RequirementWithStatus[] | undefined, filters: Filters) {
  const groups = new Map<string, RequirementWithStatus[]>();
  for (const r of requirements ?? []) {
    const group = groups.get(r.epicId) ?? [];
    group.push(r);
    groups.set(r.epicId, group);
  }
  const term = filters.search.trim().toLowerCase();
  return epics
    .filter(
      (e) =>
        (filters.includeArchived || !e.archivedAt) &&
        (!filters.priority || filters.priority === e.priority) &&
        [e.key, e.title, e.description].some((v) => v.toLowerCase().includes(term)),
    )
    .sort((a, b) => a.position - b.position)
    .map((epic) => {
      const items = groups.get(epic.id) ?? [];
      const verified = items.filter((r) => r.status === 'verified').length;
      const progress = !requirements
        ? undefined
        : items.length > 0 && verified === items.length
          ? 'Completed'
          : items.some((r) => r.status !== 'no_tests')
            ? 'In progress'
            : 'Open';
      return { epic, items, verified, progress };
    })
    .filter((row) => !filters.progress || row.progress === filters.progress);
}

export function EpicOverview({
  row,
  expanded = false,
  overview = false,
}: {
  row: ReturnType<typeof epicRows>[number];
  expanded?: boolean;
  overview?: boolean;
}) {
  const { epic, items, verified, progress } = row;
  const path = '/projects/' + epic.projectId;
  const title = (
    <>
      <span className="text-xs font-semibold text-blue-700">{epic.key}</span>
      <h3 className="mt-1 break-words font-semibold text-slate-900">{epic.title}</h3>
    </>
  );
  return (
    <div className="grid min-w-0 flex-1 gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(11rem,30%)]">
      <div className="min-w-0">
        {overview ? (
          <Link
            to={path + '/epics?epic=' + epic.id + (epic.archivedAt ? '&archived=1' : '')}
            className="block hover:underline"
          >
            {title}
          </Link>
        ) : (
          title
        )}
        {epic.description && (
          <p
            className={`mt-1 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300 ${overview ? 'line-clamp-2' : ''}`}
          >
            {epic.description}
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <PriorityBadge priority={epic.priority} />
          <span
            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${epic.archivedAt ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'}`}
          >
            {epic.archivedAt ? 'Archived' : 'Active'}
          </span>
          <time
            dateTime={epic.createdAt}
            title={'Updated ' + formatDateTime(epic.updatedAt)}
            className="text-xs text-slate-500 dark:text-slate-400"
          >
            Created {new Date(epic.createdAt).toLocaleDateString('en-US', { dateStyle: 'medium' })}
          </time>
        </div>
      </div>
      <div className="min-w-0 self-start rounded-xl bg-slate-50 p-3 dark:bg-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-1 text-xs text-slate-500 dark:text-slate-400">
          Verification
          <span
            className={`font-semibold ${progress === 'Completed' ? 'text-emerald-700 dark:text-emerald-300' : progress === 'In progress' ? 'text-blue-700 dark:text-blue-300' : 'text-slate-600 dark:text-slate-300'}`}
          >
            {progress ?? '—'}
          </span>
        </div>
        {progress && (
          <>
            {items.length > 0 && (
              <progress
                aria-label="Verified requirements"
                value={verified}
                max={items.length}
                className="mt-2 block h-1.5 w-full accent-emerald-500"
              />
            )}
            {items.length ? (
              <details className="mt-2" open={expanded}>
                <summary className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {items.length} {items.length === 1 ? 'requirement' : 'requirements'} · {verified} verified
                </summary>
                {items.map((r) => (
                  <Link
                    key={r.id}
                    to={path + '/requirements/' + r.id}
                    className="mt-2 block break-words text-sm text-blue-700 hover:underline"
                  >
                    {r.key} · {r.title}
                  </Link>
                ))}
              </details>
            ) : (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">No requirements yet</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
