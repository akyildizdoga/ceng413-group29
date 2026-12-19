import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import {
  PRIORITIES,
  REQUIREMENT_STATUS_LABELS,
  REQUIREMENT_STATUSES,
  type Priority,
  type RequirementFilter,
  type RequirementStatus,
} from '@ripple/shared';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { PriorityBadge } from '../../components/ui/PriorityBadge';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../components/ui/formatDateTime';
import { useEpics } from '../epics/queries';
import { requirementInputSchemas, useCreateRequirement, useRequirements, useSprintsForFilter } from './queries';

export function RequirementsPage() {
  const { projectId } = useParams();
  const project = projectId ?? '';
  const [filters, setFilters] = useState<RequirementFilter>({
    includeArchived: false,
  });
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    epicId: '',
    title: '',
    description: '',
    priority: 'medium' as Priority,
  });
  const [formError, setFormError] = useState('');

  const requirementsQuery = useRequirements(project, filters);
  const epicsQuery = useEpics(project, false);
  const sprintsQuery = useSprintsForFilter(project);
  const createRequirement = useCreateRequirement(project);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = requirementInputSchemas.create.safeParse(form);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid requirement');
      return;
    }
    setFormError('');
    createRequirement.mutate(parsed.data, {
      onSuccess: () => {
        setShowCreate(false);
        setForm({ epicId: '', title: '', description: '', priority: 'medium' });
      },
    });
  };

  const epics = epicsQuery.data ?? [];
  const sprints = sprintsQuery.data ?? [];

  return (
    <PageShell
      title="Requirements"
      subtitle={`Requirement management for project ${projectId ?? ''}.`}
      action={
        <Button onClick={() => setShowCreate((visible) => !visible)}>
          {showCreate ? 'Cancel' : '+ Create requirement'}
        </Button>
      }
    >
      {showCreate && (
        <form
          onSubmit={submit}
          className="mb-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Epic
              <select
                value={form.epicId}
                onChange={(event) => setForm((current) => ({ ...current, epicId: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                required
              >
                <option value="">Select an epic</option>
                {epics.map((epic) => (
                  <option key={epic.id} value={epic.id}>
                    {epic.key} · {epic.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Priority
              <select
                value={form.priority}
                onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value as Priority }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700 md:col-span-2 dark:text-slate-200">
              Title
              <input
                value={form.title}
                onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                required
              />
            </label>
            <label className="text-sm font-semibold text-slate-700 md:col-span-2 dark:text-slate-200">
              Description
              <textarea
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                rows={3}
              />
            </label>
          </div>
          {formError && <ErrorMessage error={formError} />}
          {createRequirement.error && <ErrorMessage error={createRequirement.error} />}
          <Button type="submit" className="mt-4" disabled={createRequirement.isPending}>
            {createRequirement.isPending ? 'Creating…' : 'Create requirement'}
          </Button>
        </form>
      )}

      <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-[1fr_180px_auto] dark:border-slate-700 dark:bg-slate-900">
        <input
          aria-label="Search requirements"
          placeholder="Search key, title or description"
          value={filters.q ?? ''}
          onChange={(event) =>
            setFilters((current) => ({
              ...current,
              q: event.target.value || undefined,
            }))
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        <select
          aria-label="Filter status"
          value={filters.status ?? ''}
          onChange={(event) =>
            setFilters((current) => ({
              ...current,
              status: event.target.value ? (event.target.value as RequirementStatus) : undefined,
            }))
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          <option value="">All statuses</option>
          {REQUIREMENT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {REQUIREMENT_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={filters.includeArchived}
            onChange={(event) => setFilters((current) => ({ ...current, includeArchived: event.target.checked }))}
          />
          Include archived
        </label>
      </div>

      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <select
          aria-label="Filter epic"
          value={filters.epicId ?? ''}
          onChange={(event) =>
            setFilters((current) => ({
              ...current,
              epicId: event.target.value || undefined,
            }))
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          <option value="">All epics</option>
          {epics.map((epic) => (
            <option key={epic.id} value={epic.id}>
              {epic.title}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter priority"
          value={filters.priority ?? ''}
          onChange={(event) =>
            setFilters((current) => ({
              ...current,
              priority: event.target.value ? (event.target.value as Priority) : undefined,
            }))
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          <option value="">All priorities</option>
          {PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {priority}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter sprint"
          value={filters.sprintId ?? ''}
          onChange={(event) =>
            setFilters((current) => ({
              ...current,
              sprintId: event.target.value || undefined,
            }))
          }
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          <option value="">All sprints</option>
          {sprints.map((sprint) => (
            <option key={sprint.id} value={sprint.id}>
              {sprint.name}
            </option>
          ))}
        </select>
      </div>

      {epicsQuery.isError && <ErrorMessage error={epicsQuery.error} />}
      {sprintsQuery.isError && <ErrorMessage error={sprintsQuery.error} />}
      {requirementsQuery.isLoading && <LoadingState label="Loading requirements…" />}
      {requirementsQuery.isError && <ErrorMessage error={requirementsQuery.error} />}
      {requirementsQuery.data && requirementsQuery.data.length === 0 && (
        <EmptyState title="No requirements loaded" description="Create a requirement or change the filters." />
      )}
      {requirementsQuery.data && requirementsQuery.data.length > 0 && (
        <div className="space-y-3">
          {requirementsQuery.data.map((requirement) => (
            <Card key={requirement.id} className="p-5">
              <Link to={`/projects/${project}/requirements/${requirement.id}`} className="block">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{requirement.key}</p>
                    <h2 className="mt-1 font-semibold text-slate-900 dark:text-slate-100">{requirement.title}</h2>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                      {epics.find((epic) => epic.id === requirement.epicId)?.title ?? 'Epic'}
                    </p>
                    <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
                      Updated {formatDateTime(requirement.updatedAt)}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    {requirement.archivedAt && <span>Archived</span>}
                    <StatusBadge status={requirement.status} />
                    <PriorityBadge priority={requirement.priority} />
                  </div>
                </div>
              </Link>
            </Card>
          ))}
        </div>
      )}
    </PageShell>
  );
}
