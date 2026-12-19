import { RequirementTable } from './RequirementTable';
import { ViewSwitcher } from '../../components/ui/ViewSwitcher';
import { Dialog } from '../../components/ui/Dialog';
import { useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import {
  TEXT_MAX,
  TITLE_MAX,
  PRIORITIES,
  REQUIREMENT_STATUS_LABELS,
  REQUIREMENT_STATUSES,
  type Priority,
  type RequirementFilter,
  type RequirementStatus,
} from '@ripple/shared';
import { useCreateForm } from '../../app/projectSections';
import { CountedField } from '../../components/ui/CountedField';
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
  const [params] = useSearchParams();
  const [table, setTable] = useState(false);
  const [filters, setFilters] = useState<RequirementFilter>({
    includeArchived: false,
  });
  const [showCreate, setShowCreate] = useCreateForm();
  const [form, setForm] = useState({
    epicId: params.get('epic') ?? '',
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
  const chips = [
    ['epicId', epics.find((e) => e.id === filters.epicId)?.title],
    ['sprintId', sprints.find((s) => s.id === filters.sprintId)?.name],
    ['priority', filters.priority],
    ['status', filters.status && REQUIREMENT_STATUS_LABELS[filters.status]],
    ['q', filters.q],
    ['includeArchived', filters.includeArchived ? 'Includes archived' : undefined],
  ] as const;

  return (
    <PageShell
      title="Requirements"
      subtitle="Define requirements under epics and track their test status."
      action={
        <Button onClick={() => setShowCreate(!showCreate)}>{showCreate ? 'Cancel' : '+ Create requirement'}</Button>
      }
    >
      {showCreate && epicsQuery.isSuccess && epics.length === 0 && (
        <Card className="mb-5 p-5">
          <p className="text-sm text-slate-700">Every requirement belongs to an epic. Create an epic first.</p>
          <Link className="mt-3 inline-block font-semibold text-blue-700" to={`/projects/${project}/epics?create=1`}>
            Create epic →
          </Link>
        </Card>
      )}
      {showCreate && epics.length > 0 && (
        <Dialog
          title="Create requirement"
          busy={createRequirement.isPending}
          onClose={() => {
            setFormError('');
            setShowCreate(false);
          }}
        >
          <form onSubmit={submit}>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">
                Epic
                <select
                  value={form.epicId}
                  onChange={(event) => setForm((current) => ({ ...current, epicId: event.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
              <label className="text-sm font-semibold text-slate-700">
                Priority
                <select
                  value={form.priority}
                  onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value as Priority }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {PRIORITIES.map((priority) => (
                    <option key={priority} value={priority}>
                      {priority}
                    </option>
                  ))}
                </select>
              </label>
              <CountedField
                label="Title"
                className="text-sm font-semibold text-slate-700 md:col-span-2"
                maxLength={TITLE_MAX}
                value={form.title}
                onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}

                required
              />
              <CountedField
                label="Description"
                className="text-sm font-semibold text-slate-700 md:col-span-2"
                maxLength={TEXT_MAX}
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}

                rows={3}
              />
            </div>
            {formError && <ErrorMessage error={formError} />}
            {createRequirement.error && <ErrorMessage error={createRequirement.error} />}
            <Button type="submit" className="mt-4" disabled={createRequirement.isPending}>
              {createRequirement.isPending ? 'Creating…' : 'Create requirement'}
            </Button>
          </form>
        </Dialog>
      )}

      <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-[1fr_180px_auto]">
        <CountedField
          maxLength={TITLE_MAX}
          label="Search requirements"
          placeholder="Search key, title or description"
          value={filters.q ?? ''}
          onChange={(event) =>
            setFilters((current) => ({
              ...current,
              q: event.target.value || undefined,
            }))
          }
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
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          {REQUIREMENT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {REQUIREMENT_STATUS_LABELS[status]}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-slate-600">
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
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">All sprints</option>
          {sprints.map((sprint) => (
            <option key={sprint.id} value={sprint.id}>
              {sprint.name}
            </option>
          ))}
        </select>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <span className="mr-auto font-semibold text-slate-600">
          {requirementsQuery.data?.length ?? '—'} {requirementsQuery.data?.length === 1 ? 'result' : 'results'}
        </span>
        {chips.map(
          ([key, label]) =>
            label && (
              <button
                key={key}
                className="max-w-48 truncate rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700"
                aria-label={'Remove ' + label}
                onClick={() => setFilters({ ...filters, [key]: key === 'includeArchived' ? false : undefined })}
              >
                {label} ×
              </button>
            ),
        )}
        {Object.values(filters).some(Boolean) && (
          <Button size="sm" variant="secondary" onClick={() => setFilters({ includeArchived: false })}>
            Clear filters
          </Button>
        )}
        <ViewSwitcher compact={table} change={setTable} alternative="Table" />
      </div>
      {epicsQuery.isError && <ErrorMessage error={epicsQuery.error} />}
      {sprintsQuery.isError && <ErrorMessage error={sprintsQuery.error} />}
      {requirementsQuery.isLoading && <LoadingState label="Loading requirements…" />}
      {requirementsQuery.isError && <ErrorMessage error={requirementsQuery.error} />}
      {requirementsQuery.data && requirementsQuery.data.length === 0 && (
        <EmptyState title="No requirements loaded" description="Create a requirement or change the filters." />
      )}
      {requirementsQuery.data &&
        requirementsQuery.data.length > 0 &&
        (table ? (
          <RequirementTable items={requirementsQuery.data} epics={epics} />
        ) : (
          <div className="space-y-3">
            {requirementsQuery.data.map((requirement) => (
              <Card key={requirement.id} className="p-5">
                <Link to={`/projects/${project}/requirements/${requirement.id}`} className="block">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium text-slate-500">{requirement.key}</p>
                      <h2 className="mt-1 font-semibold text-slate-900">{requirement.title}</h2>
                      <p className="mt-1 text-sm text-slate-500">
                        {epics.find((epic) => epic.id === requirement.epicId)?.title ?? 'Epic'}
                      </p>
                      <p className="mt-2 text-xs text-slate-400">Updated {formatDateTime(requirement.updatedAt)}</p>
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
        ))}
    </PageShell>
  );
}
