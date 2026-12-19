import { useId, useState } from 'react';
import {
  PRIORITIES,
  REQUIREMENT_STATUSES,
  REQUIREMENT_STATUS_LABELS,
  TITLE_MAX,
  type Epic,
  type RequirementFilter,
  type RequirementWithStatus,
  type Sprint,
} from '@ripple/shared';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { CountedField } from '../../components/ui/CountedField';

export type LibraryFilters = RequirementFilter & { linked?: 'with' | 'without' };

// The status service returns no_tests exactly when there are no active links.
export function filterLinks(items: RequirementWithStatus[], linked: LibraryFilters['linked']) {
  return linked ? items.filter((row) => (row.status === 'no_tests') === (linked === 'without')) : items;
}

interface Props {
  filters: LibraryFilters;
  change: (filters: LibraryFilters) => void;
  epics: Epic[];
  sprints?: Sprint[];
}

export function RequirementFilters({ filters, change, epics, sprints }: Props) {
  const panelId = useId();
  const [expanded, setExpanded] = useState(() => !window.matchMedia?.('(max-width: 639px)').matches);
  const options = [
    {
      key: 'epicId',
      label: 'Epic',
      empty: 'All epics',
      values: epics.map((e) => [e.id, sprints ? e.title : e.key + ' · ' + e.title]),
    },
    {
      key: 'priority',
      label: 'Priority',
      empty: 'All priorities',
      values: PRIORITIES.map((p) => [p, p[0]!.toUpperCase() + p.slice(1)]),
    },
    {
      key: 'linked',
      label: 'Linked tests',
      empty: 'Any',
      values: [
        ['with', 'With tests'],
        ['without', 'Without tests'],
      ],
    },
    {
      key: 'status',
      label: 'Status',
      empty: 'All statuses',
      values: REQUIREMENT_STATUSES.map((s) => [s, REQUIREMENT_STATUS_LABELS[s]]),
    },
    { key: 'sprintId', label: 'Sprint', empty: 'All sprints', values: sprints?.map((s) => [s.id, s.name]) },
  ] as const;
  const chips = [
    ...options.map(({ key, values }) => ({ key, label: values?.find(([id]) => id === filters[key])?.[1] })),
    { key: 'q', label: filters.q },
    { key: 'includeArchived', label: filters.includeArchived ? 'Includes archived' : undefined },
  ];
  const active = Object.values(filters).some(Boolean);
  return (
    <Card className="mb-5">
      <div className="flex items-center gap-2 px-5 py-3">
        <h2 className="mr-auto">
          <button
            type="button"
            className="flex items-center gap-2 py-2 text-sm font-semibold"
            aria-expanded={expanded}
            aria-controls={panelId}
            onClick={() => setExpanded(!expanded)}
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className="size-4 text-blue-700"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            >
              <path d="M3 4h18l-7 9v6l-4 2v-8z" />
            </svg>
            Filters
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              className={`size-3 text-slate-500 ${expanded ? 'rotate-180' : ''}`}
            >
              <path d="m3 6 5 5 5-5" />
            </svg>
          </button>
        </h2>
        <Button size="sm" variant="secondary" disabled={!active} onClick={() => change({ includeArchived: false })}>
          Clear filters
        </Button>
      </div>
      <div id={panelId} hidden={!expanded}>
        <div className="grid gap-4 border-t border-slate-200 p-5 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:text-slate-200 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))]">
          <div className="grid min-w-0 gap-2 sm:col-span-2 md:col-span-3 xl:col-span-1">
            <span>Search</span>
            <CountedField
              maxLength={TITLE_MAX}
              label="Search requirements"
              placeholder="ID, title or description"
              value={filters.q ?? ''}
              onChange={(event) => change({ ...filters, q: event.target.value || undefined })}
            />
          </div>
          {options.map(
            ({ key, label, empty, values }) =>
              values && (
                <label key={key} className="grid min-w-0 gap-2">
                  {label}
                  <select
                    aria-label={'Filter ' + label.toLowerCase()}
                    value={filters[key] ?? ''}
                    onChange={(event) => change({ ...filters, [key]: event.target.value || undefined })}
                    className="w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm font-normal text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="">{empty}</option>
                    {values.map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              ),
          )}
          <label className="flex items-center gap-2 self-end py-2 text-sm font-normal">
            <input
              type="checkbox"
              checked={filters.includeArchived}
              onChange={(event) => change({ ...filters, includeArchived: event.target.checked })}
            />
            Include archived
          </label>
        </div>
      </div>
      {active && (
        <div className="flex flex-wrap gap-2 px-5 pb-4">
          {chips.map(
            ({ key, label }) =>
              label && (
                <button
                  key={key}
                  className="max-w-48 truncate rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300"
                  aria-label={'Remove ' + (key === 'priority' ? filters.priority : label)}
                  onClick={() => change({ ...filters, [key]: key === 'includeArchived' ? false : undefined })}
                >
                  {label} ×
                </button>
              ),
          )}
        </div>
      )}
    </Card>
  );
}
