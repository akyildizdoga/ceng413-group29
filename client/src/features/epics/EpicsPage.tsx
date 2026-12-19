import { useMemo, useState, type FormEvent } from 'react';
import { useParams } from 'react-router';
import { reorderSchema, type Epic, type Priority } from '@ripple/shared';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { PriorityBadge } from '../../components/ui/PriorityBadge';
import { formatDateTime } from '../../components/ui/formatDateTime';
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
  const { projectId } = useParams();
  const id = projectId ?? '';
  const [includeArchived, setIncludeArchived] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
  const [showCreate, setShowCreate] = useState(false);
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

  const visibleEpics = useMemo(() => {
    const epics = epicsQuery.data ?? [];
    return epics
      .filter((epic) => includeArchived || !epic.archivedAt)
      .filter((epic) => priorityFilter === 'all' || epic.priority === priorityFilter)
      .sort((a, b) => a.position - b.position);
  }, [epicsQuery.data, priorityFilter, includeArchived]);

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
        setShowCreate(false);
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
    if (!window.confirm(message)) return;
    if (epic.archivedAt) unarchiveEpic.mutate(epic.id);
    else archiveEpic.mutate(epic.id);
  };

  const moveEpic = (epicId: string, direction: -1 | 1) => {
    const ordered = [...(epicsQuery.data ?? [])].sort((a, b) => a.position - b.position);
    const visibleIndex = visibleEpics.findIndex((epic) => epic.id === epicId);
    const neighbor = visibleEpics[visibleIndex + direction];
    if (visibleIndex < 0 || !neighbor) return;
    const index = ordered.findIndex((epic) => epic.id === epicId);
    const nextIndex = ordered.findIndex((epic) => epic.id === neighbor.id);
    [ordered[index], ordered[nextIndex]] = [ordered[nextIndex]!, ordered[index]!];
    const parsed = reorderSchema.safeParse({ ids: ordered.map((epic) => epic.id) });
    if (parsed.success) reorderEpics.mutate(parsed.data.ids);
  };

  if (!projectId) return <ErrorMessage error={new Error('Project id is missing')} />;

  return (
    <PageShell
      title="Epics"
      subtitle={`Epic management for project ${projectId ?? ''}.`}
      action={
        <Button onClick={() => setShowCreate((visible) => !visible)}>{showCreate ? 'Cancel' : '+ Create epic'}</Button>
      }
    >
      {showCreate && (
        <form
          onSubmit={submitCreate}
          className="mb-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Title
              <input
                value={createForm.title}
                onChange={(event) => setCreateForm((current) => ({ ...current, title: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                required
              />
            </label>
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
            <label className="text-sm font-semibold text-slate-700 md:col-span-2 dark:text-slate-200">
              Description
              <textarea
                value={createForm.description}
                onChange={(event) => setCreateForm((current) => ({ ...current, description: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                rows={3}
              />
            </label>
          </div>
          {formError && <ErrorMessage error={formError} />}
          {createEpic.error && <ErrorMessage error={createEpic.error} />}
          <Button type="submit" className="mt-4" disabled={createEpic.isPending}>
            {createEpic.isPending ? 'Creating…' : 'Create epic'}
          </Button>
        </form>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
        <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
          Priority
          <select
            value={priorityFilter}
            onChange={(event) => setPriorityFilter(event.target.value as 'all' | Priority)}
            className="ml-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="all">All priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(event) => setIncludeArchived(event.target.checked)}
          />
          Include archived
        </label>
      </div>

      {epicsQuery.isLoading && <LoadingState label="Loading epics…" />}
      {epicsQuery.isError && <ErrorMessage error={epicsQuery.error} />}
      {epicsQuery.data && visibleEpics.length === 0 && (
        <EmptyState title="No epics loaded" description="Create an epic to begin." />
      )}

      <div className="space-y-3">
        {visibleEpics.map((epic) => (
          <Card key={epic.id} className="p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{epic.key}</p>
                <h2 className="mt-1 font-semibold text-slate-900 dark:text-slate-100">{epic.title}</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  {epic.description || 'No description.'}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <PriorityBadge priority={epic.priority} />
                  {epic.archivedAt && (
                    <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                      Archived
                    </span>
                  )}
                  <span className="text-xs text-slate-400 dark:text-slate-500">
                    Updated {formatDateTime(epic.updatedAt)}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => moveEpic(epic.id, -1)}>
                  ↑
                </Button>
                <Button variant="secondary" size="sm" onClick={() => moveEpic(epic.id, 1)}>
                  ↓
                </Button>
                <Button variant="secondary" size="sm" onClick={() => startEdit(epic)}>
                  Edit
                </Button>
                <Button
                  variant={epic.archivedAt ? 'secondary' : 'danger'}
                  size="sm"
                  onClick={() => toggleArchive(epic)}
                >
                  {epic.archivedAt ? 'Unarchive' : 'Archive'}
                </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {editing && (
        <form
          onSubmit={submitEdit}
          className="mt-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900"
        >
          <h2 className="font-semibold text-slate-900 dark:text-slate-100">Edit {editing.key}</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Title
              <input
                value={editForm.title}
                onChange={(event) => setEditForm((current) => ({ ...current, title: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                required
              />
            </label>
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
            <label className="text-sm font-semibold text-slate-700 md:col-span-2 dark:text-slate-200">
              Description
              <textarea
                value={editForm.description}
                onChange={(event) => setEditForm((current) => ({ ...current, description: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                rows={3}
              />
            </label>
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
      )}

      {(archiveEpic.error || unarchiveEpic.error || reorderEpics.error) && (
        <ErrorMessage error={archiveEpic.error ?? unarchiveEpic.error ?? reorderEpics.error} />
      )}
    </PageShell>
  );
}
