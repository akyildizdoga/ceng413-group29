import { useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import {
  TEXT_MAX,
  TITLE_MAX,
  epicSchema,
  type CreateEpicInput,
  type Epic,
  type Priority,
  type UpdateEpicInput,
} from '@ripple/shared';
import { apiSend } from '../../api/http';
import { invalidateProject } from '../../api/queryKeys';
import { statusRefetchInterval } from '../../api/useStatusQuery';
import { requirementsQuery } from '../requirements/queries';
import { useProjects } from '../projects/queries';
import { CountedField } from '../../components/ui/CountedField';
import { Dialog, useConfirmation } from '../../components/ui/Dialog';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { PriorityBadge } from '../../components/ui/PriorityBadge';
import { epicsQuery, epicInputSchemas } from './queries';
import { EpicFilters, epicRows, initialEpicFilters } from './EpicOverview';

export function WorkspaceEpicsPage() {
  const queryClient = useQueryClient();
  const { ask, confirmation } = useConfirmation();
  const [params, setParams] = useSearchParams();
  const projects = useProjects(false);
  const activeProjects = projects.data ?? [];
  const [filters, setFilters] = useState(initialEpicFilters);
  const [showCreate, setShowCreate] = useState(params.get('create') === '1');
  const [projectId, setProjectId] = useState('');
  const [createForm, setCreateForm] = useState({ title: '', description: '', priority: 'medium' as Priority });
  const [editing, setEditing] = useState<Epic | null>(null);
  const [editForm, setEditForm] = useState({ title: '', description: '', priority: 'medium' as Priority });
  const [formError, setFormError] = useState('');

  const epicQueries = useQueries({ queries: activeProjects.map((project) => epicsQuery(project.id, true)) });
  const requirementQueries = useQueries({
    queries: activeProjects.map((project) => ({
      ...requirementsQuery(project.id, { includeArchived: false }),
      refetchInterval: statusRefetchInterval,
      refetchIntervalInBackground: false,
    })),
  });
  const selectedProjectId = projectId || activeProjects[0]?.id || '';

  const createEpic = useMutation({
    meta: { successMessage: 'Epic created' },
    mutationFn: ({ targetProjectId, input }: { targetProjectId: string; input: CreateEpicInput }) =>
      apiSend('POST', `/api/v1/projects/${targetProjectId}/epics`, input, epicSchema),
    onSuccess: async (_epic, variables) => invalidateProject(queryClient, variables.targetProjectId),
  });
  const updateEpic = useMutation({
    meta: { successMessage: 'Epic updated' },
    mutationFn: ({ epic, input }: { epic: Epic; input: UpdateEpicInput }) =>
      apiSend('PATCH', `/api/v1/epics/${epic.id}`, input, epicSchema),
    onSuccess: async (epic) => {
      await invalidateProject(queryClient, epic.projectId);
      setEditing(null);
    },
  });
  const archiveEpic = useMutation({
    meta: { successMessage: 'Epic archived' },
    mutationFn: (epic: Epic) => apiSend('POST', `/api/v1/epics/${epic.id}/archive`, undefined, epicSchema),
    onSuccess: async (epic) => invalidateProject(queryClient, epic.projectId),
  });
  const unarchiveEpic = useMutation({
    meta: { successMessage: 'Epic restored' },
    mutationFn: (epic: Epic) => apiSend('POST', `/api/v1/epics/${epic.id}/unarchive`, undefined, epicSchema),
    onSuccess: async (epic) => invalidateProject(queryClient, epic.projectId),
  });

  const epics = epicQueries.flatMap((query) => query.data ?? []);
  const requirements = requirementQueries.flatMap((query) => query.data ?? []);
  const rows = epicRows(epics, requirements, filters)
    .map((row) => ({ ...row, project: activeProjects.find((project) => project.id === row.epic.projectId) }))
    .filter((row) => row.project)
    .sort((a, b) => a.project!.key.localeCompare(b.project!.key) || a.epic.position - b.epic.position);
  const dataLoading =
    projects.isPending ||
    epicQueries.some((query) => query.isPending) ||
    requirementQueries.some((query) => query.isPending);
  const dataError =
    projects.error ??
    epicQueries.find((query) => query.error)?.error ??
    requirementQueries.find((query) => query.error)?.error;

  const submitCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = epicInputSchemas.create.safeParse(createForm);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid epic');
      return;
    }
    if (!selectedProjectId) return;
    setFormError('');
    createEpic.mutate(
      { targetProjectId: selectedProjectId, input: parsed.data },
      {
        onSuccess: () => {
          setShowCreate(false);
          setCreateForm({ title: '', description: '', priority: 'medium' });
          const next = new URLSearchParams(params);
          next.delete('create');
          setParams(next, { replace: true });
        },
      },
    );
  };

  const startEdit = (epic: Epic) => {
    setEditing(epic);
    setEditForm({ title: epic.title, description: epic.description, priority: epic.priority });
  };

  const submitEdit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing) return;
    const parsed = epicInputSchemas.update.safeParse(editForm);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid epic');
      return;
    }
    setFormError('');
    updateEpic.mutate({ epic: editing, input: parsed.data });
  };

  const toggleArchive = (epic: Epic) => {
    const archived = Boolean(epic.archivedAt);
    ask(
      archived ? 'Restore epic' : 'Archive epic',
      archived
        ? 'Unarchive this epic?'
        : 'Archive this epic? It cannot be archived while requirements are in an Active sprint.',
      () => (archived ? unarchiveEpic.mutate(epic) : archiveEpic.mutate(epic)),
    );
  };

  return (
    <PageShell
      title="Epics"
      subtitle="Plan priorities and track verification across each epic’s requirements."
      action={
        <Button disabled={!activeProjects.length} onClick={() => setShowCreate(true)}>
          + Create epic
        </Button>
      }
    >
      <EpicFilters value={filters} change={setFilters} />
      <div className="mb-3 flex items-center gap-2">
        <h2 className="text-base font-semibold">Epic List</h2>
        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700" aria-live="polite">
          {dataLoading ? '—' : rows.length}
        </span>
      </div>
      {dataError && <ErrorMessage error={dataError} />}
      {dataLoading && <LoadingState label="Loading epics…" />}
      {!dataLoading && !dataError && !rows.length && (
        <EmptyState title="No epics loaded" description="Create an epic to begin." />
      )}
      {!dataLoading && rows.length > 0 && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] table-fixed border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950">
                <tr>
                  <th scope="col" className="w-32 px-4 py-3 font-semibold">
                    Project
                  </th>
                  <th scope="col" className="w-64 px-4 py-3 font-semibold">
                    Title
                  </th>
                  <th scope="col" className="w-28 px-4 py-3 font-semibold">
                    Priority
                  </th>
                  <th scope="col" className="w-32 px-4 py-3 font-semibold">
                    Verification
                  </th>
                  <th scope="col" className="w-32 px-4 py-3 font-semibold">
                    Created
                  </th>
                  <th scope="col" className="w-52 px-4 py-3 font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map(({ epic, project, progress }) => (
                  <tr key={epic.id} className="align-top hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-4">
                      <div className="font-medium text-slate-700 dark:text-slate-200">{project!.key}</div>
                      <div className="mt-1 text-xs text-slate-500">{project!.name}</div>
                    </td>
                    <td className="max-w-xl px-4 py-4">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{epic.title}</div>
                      <div className="mt-1 text-xs font-medium text-blue-700">{epic.key}</div>
                      {epic.description && (
                        <p className="mt-1 line-clamp-2 text-xs text-slate-500">{epic.description}</p>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <PriorityBadge priority={epic.priority} />
                    </td>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${epic.archivedAt ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' : progress === 'Completed' ? 'bg-emerald-50 text-emerald-700' : progress === 'In progress' ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}
                      >
                        {epic.archivedAt ? 'Archived' : (progress ?? 'Open')}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-slate-500">
                      <time dateTime={epic.createdAt}>
                        {new Date(epic.createdAt).toLocaleDateString('en-US', { dateStyle: 'medium' })}
                      </time>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-nowrap gap-2 whitespace-nowrap">
                        <Button variant="secondary" size="sm" onClick={() => startEdit(epic)}>
                          Edit
                        </Button>
                        <Button
                          variant={epic.archivedAt ? 'secondary' : 'danger'}
                          size="sm"
                          onClick={() => toggleArchive(epic)}
                        >
                          {epic.archivedAt ? 'Restore' : 'Archive'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {showCreate && (
        <Dialog title="Create epic" busy={createEpic.isPending} onClose={() => setShowCreate(false)}>
          <form onSubmit={submitCreate}>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">
                Project
                <select
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={selectedProjectId}
                  onChange={(event) => setProjectId(event.target.value)}
                  required
                >
                  {activeProjects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.key} — {project.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-700">
                Priority
                <select
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={createForm.priority}
                  onChange={(event) =>
                    setCreateForm((current) => ({ ...current, priority: event.target.value as Priority }))
                  }
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </label>
              <CountedField
                label="Title"
                className="text-sm font-semibold text-slate-700 md:col-span-2"
                maxLength={TITLE_MAX}
                value={createForm.title}
                onChange={(event) => setCreateForm((current) => ({ ...current, title: event.target.value }))}
                required
              />
              <CountedField
                label="Description"
                className="text-sm font-semibold text-slate-700 md:col-span-2"
                maxLength={TEXT_MAX}
                value={createForm.description}
                onChange={(event) => setCreateForm((current) => ({ ...current, description: event.target.value }))}
                rows={3}
              />
            </div>
            {formError && <ErrorMessage error={formError} />}
            {createEpic.error && <ErrorMessage error={createEpic.error} />}
            <Button type="submit" className="mt-4" disabled={createEpic.isPending || !selectedProjectId}>
              {createEpic.isPending ? 'Creating…' : 'Create epic'}
            </Button>
          </form>
        </Dialog>
      )}
      {editing && (
        <Dialog title={`Edit ${editing.key}`} busy={updateEpic.isPending} onClose={() => setEditing(null)}>
          <form onSubmit={submitEdit}>
            <div className="grid gap-4 md:grid-cols-2">
              <CountedField
                label="Title"
                className="text-sm font-semibold text-slate-700"
                maxLength={TITLE_MAX}
                value={editForm.title}
                onChange={(event) => setEditForm((current) => ({ ...current, title: event.target.value }))}
                required
              />
              <label className="text-sm font-semibold text-slate-700">
                Priority
                <select
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  value={editForm.priority}
                  onChange={(event) =>
                    setEditForm((current) => ({ ...current, priority: event.target.value as Priority }))
                  }
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </label>
              <CountedField
                label="Description"
                className="text-sm font-semibold text-slate-700 md:col-span-2"
                maxLength={TEXT_MAX}
                value={editForm.description}
                onChange={(event) => setEditForm((current) => ({ ...current, description: event.target.value }))}
                rows={3}
              />
            </div>
            {formError && <ErrorMessage error={formError} />}
            {updateEpic.error && <ErrorMessage error={updateEpic.error} />}
            <div className="mt-4 flex gap-2">
              <Button type="submit" disabled={updateEpic.isPending}>
                {updateEpic.isPending ? 'Saving…' : 'Save'}
              </Button>
              <Button variant="secondary" onClick={() => setEditing(null)}>
                Cancel
              </Button>
            </div>
          </form>
        </Dialog>
      )}
      {(archiveEpic.error || unarchiveEpic.error) && <ErrorMessage error={archiveEpic.error ?? unarchiveEpic.error} />}
      {confirmation}
    </PageShell>
  );
}
