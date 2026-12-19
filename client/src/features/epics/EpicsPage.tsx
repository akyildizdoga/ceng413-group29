import { EpicFilters, epicRows, initialEpicFilters } from './EpicOverview';
import { useProject } from '../projects/queries';
import { useReorder } from '../../components/ui/useReorder';
import { useRequirements } from '../requirements/queries';
import { Dialog, useConfirmation } from '../../components/ui/Dialog';
import { useState, type FormEvent } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { TEXT_MAX, TITLE_MAX, reorderSchema, type Epic, type Priority } from '@ripple/shared';
import { useCreateForm } from '../../app/projectSections';
import { CountedField } from '../../components/ui/CountedField';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import {
  epicInputSchemas,
  useArchiveEpic,
  useCreateEpic,
  useEpics,
  useReorderEpics,
  useUnarchiveEpic,
  useUpdateEpic,
} from './queries';

export function EpicsPage() {
  const { ask, confirmation } = useConfirmation();
  const { projectId } = useParams();
  const id = projectId ?? '';
  const [params, setParams] = useSearchParams();
  const selectedEpic = params.get('epic');
  const requirements = useRequirements(id, { includeArchived: false });
  const [filters, setFilters] = useState({ ...initialEpicFilters, includeArchived: params.get('archived') === '1' });
  const [showCreate, setShowCreate] = useCreateForm();
  const [createForm, setCreateForm] = useState({
    title: '',
    description: '',
    priority: 'medium' as Priority,
  });
  const [editing, setEditing] = useState<Epic | null>(null);
  const [editForm, setEditForm] = useState({
    title: '',
    description: '',
    priority: 'medium' as Priority,
  });
  const [formError, setFormError] = useState('');

  const epicsQuery = useEpics(id, true);
  const createEpic = useCreateEpic(id);
  const updateEpic = useUpdateEpic(id);
  const archiveEpic = useArchiveEpic(id);
  const unarchiveEpic = useUnarchiveEpic(id);
  const reorderEpics = useReorderEpics(id);

  const project = useProject(id);
  const rows = epicRows(epicsQuery.data ?? [], requirements.isSuccess ? requirements.data : undefined, filters).filter(
    (row) => !selectedEpic || row.epic.id === selectedEpic,
  );
  const context = project.data && (
    <div className="mb-4 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800">
      <p className="font-semibold">
        {project.data.key} · {project.data.name}
      </p>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
        Verification starts open and completes when all active requirements are verified.
      </p>
    </div>
  );

  const submitCreate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = epicInputSchemas.create.safeParse(createForm);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid epic');
      return;
    }
    setFormError('');
    createEpic.mutate(parsed.data, {
      onSuccess: () => {
        setParams({});
        setFilters(initialEpicFilters);
        setCreateForm({ title: '', description: '', priority: 'medium' });
      },
    });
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
    updateEpic.mutate({ epicId: editing.id, input: parsed.data }, { onSuccess: () => setEditing(null) });
  };

  const toggleArchive = (epic: Epic) => {
    const message = epic.archivedAt
      ? 'Unarchive this epic?'
      : 'Archive this epic? It cannot be archived while requirements are in an Active sprint.';
    ask(epic.archivedAt ? 'Restore epic' : 'Archive epic', message, () => {
      if (epic.archivedAt) unarchiveEpic.mutate(epic.id);
      else archiveEpic.mutate(epic.id);
    });
  };

  const order = useReorder(
    (epicsQuery.data ?? []).map((e) => e.id),
    rows.map(({ epic }) => epic.id),
    reorderEpics.isPending,
    (ids) => {
      const parsed = reorderSchema.safeParse({ ids });
      if (parsed.success) reorderEpics.mutate(parsed.data.ids);
    },
  );
  if (!projectId) return <ErrorMessage error={new Error('Project id is missing')} />;

  return (
    <PageShell
      title="Epics"
      subtitle="Plan priorities and track verification across each epic’s requirements."
      action={<Button onClick={() => setShowCreate(!showCreate)}>{showCreate ? 'Cancel' : '+ Create epic'}</Button>}
    >
      {showCreate && (
        <Card className="mb-5 p-5 sm:p-6">
          <form onSubmit={submitCreate}>
            <h2 className="mb-5 text-lg font-semibold">Add New Epic</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="min-w-0 text-sm font-semibold text-slate-700 dark:text-slate-200">
                Project <span aria-hidden="true">*</span>
                <div className="mt-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-normal dark:border-slate-700 dark:bg-slate-950">
                  {project.data ? `${project.data.key} — ${project.data.name}` : 'Loading project…'}
                </div>
              </div>
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Priority
                <select
                  value={createForm.priority}
                  onChange={(event) =>
                    setCreateForm((current) => ({ ...current, priority: event.target.value as Priority }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </label>
              <CountedField
                label="Title"
                className="text-sm font-semibold text-slate-700 dark:text-slate-200 md:col-span-2"
                maxLength={TITLE_MAX}
                value={createForm.title}
                onChange={(event) => setCreateForm((current) => ({ ...current, title: event.target.value }))}
                required
              />
              <CountedField
                label="Description"
                className="text-sm font-semibold text-slate-700 dark:text-slate-200 md:col-span-2"
                maxLength={TEXT_MAX}
                value={createForm.description}
                onChange={(event) => setCreateForm((current) => ({ ...current, description: event.target.value }))}

                rows={3}
              />
            </div>
            {formError && <ErrorMessage error={formError} />}
            {createEpic.error && <ErrorMessage error={createEpic.error} />}
            <Button type="submit" className="mt-4" disabled={createEpic.isPending || project.isLoading}>
              {createEpic.isPending ? 'Saving…' : 'Save Epic'}
            </Button>
          </form>
        </Card>
      )}

      <EpicFilters value={filters} change={setFilters} />
      {requirements.isError && (
        <p className="mb-4 text-sm text-amber-700 dark:text-amber-300">Requirement progress is unavailable.</p>
      )}
      {(epicsQuery.isLoading || (filters.progress && requirements.isPending)) && (
        <LoadingState label="Loading epics…" />
      )}
      {epicsQuery.isError && <ErrorMessage error={epicsQuery.error} />}
      {epicsQuery.data && (!filters.progress || requirements.isSuccess) && rows.length === 0 && (
        <EmptyState
          title={epicsQuery.data.length ? 'No matching epics' : 'No epics loaded'}
          description={epicsQuery.data.length ? 'Clear filters or include archived epics.' : 'Create an epic to begin.'}
        />
      )}

      {rows.length > 0 && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 px-5 pb-3 pt-5">
            <h2 className="text-base font-semibold">Epic List</h2>
            <span
              className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700"
              aria-live="polite"
            >
              {rows.length}
            </span>
            {selectedEpic && (
              <Button
                variant="ghost"
                className="ml-auto"
                onClick={() => {
                  setParams({});
                  setFilters(initialEpicFilters);
                }}
              >
                Show all epics
              </Button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950">
                <tr>
                  <th scope="col" className="w-32 px-4 py-3 font-semibold">
                    Project
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    Title
                  </th>
                  <th scope="col" className="w-28 px-4 py-3 font-semibold">
                    Priority
                  </th>
                  <th scope="col" className="w-40 px-4 py-3 font-semibold">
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
                {rows.map((row) => {
                  const { epic, progress } = row;
                  return (
                    <tr
                      key={epic.id}
                      {...order.row(epic.id)}
                      className="align-top hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-4">
                        <div className="font-medium text-slate-700 dark:text-slate-200">{project.data?.key ?? '…'}</div>
                        {project.data?.name && (
                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{project.data.name}</div>
                        )}
                      </td>
                      <td className="max-w-xl px-4 py-4">
                        <div className="flex items-start gap-2">
                          <span
                            {...order.handle(epic.id)}
                            className="mt-0.5 shrink-0 rounded px-1 text-slate-400 dark:text-slate-500"
                            aria-label={`Reorder ${epic.key}`}
                          >
                            ⠿
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{epic.title}</div>
                            <div className="mt-1 text-xs font-medium text-blue-700">{epic.key}</div>
                            {epic.description && (
                              <p className="mt-1 line-clamp-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                                {epic.description}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${epic.priority === 'critical' || epic.priority === 'high' ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}
                        >
                          {epic.priority.charAt(0).toUpperCase() + epic.priority.slice(1)}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${epic.archivedAt ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' : progress === 'Completed' ? 'bg-emerald-50 text-emerald-700' : progress === 'In progress' ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}
                        >
                          {epic.archivedAt ? 'Archived' : (progress ?? 'Loading')}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-slate-500">
                        <time className="dark:text-slate-400" dateTime={epic.createdAt}>
                          {new Date(epic.createdAt).toLocaleDateString('en-US', { dateStyle: 'medium' })}
                        </time>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap gap-2">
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
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {editing && (
        <Dialog
          title={`Edit ${editing.key}`}
          busy={updateEpic.isPending}
          onClose={() => {
            setFormError('');
            setEditing(null);
          }}
        >
          <form onSubmit={submitEdit}>
            {context}
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <CountedField
                label="Title"
                className="text-sm font-semibold text-slate-700 dark:text-slate-200"
                maxLength={TITLE_MAX}
                value={editForm.title}
                onChange={(event) => setEditForm((current) => ({ ...current, title: event.target.value }))}

                required
              />
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Priority
                <select
                  value={editForm.priority}
                  onChange={(event) =>
                    setEditForm((current) => ({ ...current, priority: event.target.value as Priority }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </label>
              <CountedField
                label="Description"
                className="text-sm font-semibold text-slate-700 dark:text-slate-200 md:col-span-2"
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

      {(archiveEpic.error || unarchiveEpic.error || reorderEpics.error) && (
        <ErrorMessage error={archiveEpic.error ?? unarchiveEpic.error ?? reorderEpics.error} />
      )}
      {confirmation}
    </PageShell>
  );
}
