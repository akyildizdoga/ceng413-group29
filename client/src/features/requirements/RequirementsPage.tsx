import { RequirementFilters, filterLinks, type LibraryFilters } from './RequirementFilters';
import { RequirementTable } from './RequirementTable';
import { ViewSwitcher } from '../../components/ui/ViewSwitcher';
import { Dialog } from '../../components/ui/Dialog';
import { useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { TEXT_MAX, TITLE_MAX, PRIORITIES, type Priority } from '@ripple/shared';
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
import { useProject } from '../projects/queries';
import { useEpics } from '../epics/queries';
import { requirementInputSchemas, useCreateRequirement, useAssignSprint, useRequirements } from './queries';
import { useSprints } from '../sprints/queries';

export function RequirementsPage() {
  const { projectId } = useParams();
  const project = projectId ?? '';
  const [params] = useSearchParams();
  const [table, setTable] = useState(true);
  const [filters, setFilters] = useState<LibraryFilters>({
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

  const { linked, ...query } = filters;
  const requirementsQuery = useRequirements(project, query);
  const rows = filterLinks(requirementsQuery.data ?? [], linked);
  const epicsQuery = useEpics(project, false);
  const sprintsQuery = useSprints(project);
  const createRequirement = useCreateRequirement(project);

  const currentProject = useProject(project);
  const [sprintId, setSprintId] = useState('');
  const assign = useAssignSprint(project);
  const busy = createRequirement.isPending || assign.isPending;
  function closeForm() {
    setShowCreate(false);
    setFormError('');
    createRequirement.reset();
    setSprintId('');
  }
  function addToSprint(requirementId: string) {
    assign.mutate({ sprintId, requirementId });
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const parsed = requirementInputSchemas.create.safeParse(form);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid requirement');
      return;
    }
    setFormError('');
    createRequirement.mutate(parsed.data, {
      onSuccess: (created) => {
        if (sprintId) addToSprint(created.id);
        closeForm();
        setForm({ epicId: '', title: '', description: '', priority: 'medium' });
      },
    });
  };

  const epics = epicsQuery.data ?? [];
  const sprints = sprintsQuery.data ?? [];
  return (
    <PageShell
      title="Requirements"
      subtitle="Browse requirements by epic, linked tests and verification status."
      action={
        <Button disabled={busy || assign.isError} onClick={() => setShowCreate(!showCreate)}>
          {showCreate ? 'Cancel' : '+ Create requirement'}
        </Button>
      }
    >
      {assign.isError && (
        <Card className="mb-4 space-y-3 p-4">
          <p role="alert">Requirement saved. Sprint assignment failed.</p>
          <ErrorMessage error={assign.error} />
          <div className="flex gap-2">
            <Button onClick={() => assign.mutate(assign.variables)}>Retry assignment</Button>
            <Button variant="secondary" onClick={() => assign.reset()}>
              Dismiss
            </Button>
          </div>
        </Card>
      )}
      {showCreate && epicsQuery.isSuccess && epics.length === 0 && (
        <Card className="mb-5 p-5">
          <p className="text-sm text-slate-700 dark:text-slate-200">
            Every requirement belongs to an epic. Create an epic first.
          </p>
          <Link className="mt-3 inline-block font-semibold text-blue-700" to={`/projects/${project}/epics?create=1`}>
            Create epic →
          </Link>
        </Card>
      )}
      {showCreate && epics.length > 0 && (
        <Dialog title="Create requirement" busy={busy} onClose={closeForm}>
          <form onSubmit={submit}>
            <div className="mb-4 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800">
              <p className="font-semibold">
                {currentProject.data ? currentProject.data.key + ' · ' + currentProject.data.name : 'Current project'}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Ripple assigns the ID on save and calculates status from linked tests.
              </p>
            </div>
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
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200 md:col-span-2">
                Sprint (optional)
                <select
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  value={sprintId}
                  onChange={(event) => setSprintId(event.target.value)}
                >
                  <option value="">No sprint</option>
                  {sprints
                    .filter((s) => s.state !== 'completed' && s.projectId === project)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} · {s.state}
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
            <Button type="submit" className="mt-4" disabled={busy}>
              {createRequirement.isPending ? 'Creating…' : 'Create requirement'}
            </Button>
          </form>
        </Dialog>
      )}

      <RequirementFilters filters={filters} change={setFilters} epics={epics} sprints={sprints} />
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">All requirements</h2>
          <span
            className="mr-auto rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700"
            aria-live="polite"
          >
            {requirementsQuery.data ? rows.length : '—'}
          </span>
          <ViewSwitcher compact={table} change={setTable} alternative="Table" />
        </div>
        {epicsQuery.isError && <ErrorMessage error={epicsQuery.error} />}
        {sprintsQuery.isError && <ErrorMessage error={sprintsQuery.error} />}
        {requirementsQuery.isLoading && <LoadingState label="Loading requirements…" />}
        {requirementsQuery.isError && <ErrorMessage error={requirementsQuery.error} />}
        {requirementsQuery.data &&
          (table ? (
            <RequirementTable
              items={rows}
              epics={epics}
              projectId={project}
              projectName={currentProject.data?.name}
              projectKey={currentProject.data?.key}
              sprints={sprints}
              selectedSprint={filters.sprintId}
              empty={Object.values(filters).some(Boolean) ? 'No requirements match.' : 'No requirements loaded'}
            />
          ) : !rows.length ? (
            <EmptyState title="No requirements loaded" description="Create a requirement or change the filters." />
          ) : (
            <div className="space-y-3 p-3">
              {rows.map((requirement) => (
                <Card key={requirement.id} className="p-5">
                  <Link to={`/projects/${project}/requirements/${requirement.id}`} className="block">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium text-slate-500">{requirement.key}</p>
                        <h2 className="mt-1 font-semibold text-slate-900">{requirement.title}</h2>
                        {requirement.description && (
                          <p className="mt-1 line-clamp-2 text-sm text-slate-500">{requirement.description}</p>
                        )}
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
      </Card>
    </PageShell>
  );
}
