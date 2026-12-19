import { useReorder } from '../../components/ui/useReorder';
import { useRequirements } from '../requirements/queries';
import { Dialog, useConfirmation } from '../../components/ui/Dialog';
import { useMemo, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import {
  TEXT_MAX,
  TITLE_MAX,
  reorderSchema,
  type Epic,
  type Priority,
  type RequirementWithStatus,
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
  const { ask, confirmation } = useConfirmation();
  const { projectId } = useParams();
  const id = projectId ?? '';
  const [params, setParams] = useSearchParams();
  const selectedEpic = params.get('epic');
  const requirements = useRequirements(id, { includeArchived: false });
  const [includeArchived, setIncludeArchived] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState<'all' | Priority>('all');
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

  const visibleEpics = useMemo(() => {
    const epics = epicsQuery.data ?? [];
    return epics
      .filter((epic) => !selectedEpic || selectedEpic === epic.id)
      .filter((epic) => includeArchived || !epic.archivedAt)
      .filter((epic) => priorityFilter === 'all' || epic.priority === priorityFilter)
      .sort((a, b) => a.position - b.position);
  }, [epicsQuery.data, priorityFilter, includeArchived, selectedEpic]);

  const byEpic = useMemo(() => {
    const groups = new Map<string, RequirementWithStatus[]>();
    for (const requirement of requirements.data ?? []) {
      const group = groups.get(requirement.epicId) ?? [];
      group.push(requirement);
      groups.set(requirement.epicId, group);
    }
    return groups;
  }, [requirements.data]);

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
    ask(epic.archivedAt ? 'Restore epic' : 'Archive epic', message, () => {
      if (epic.archivedAt) unarchiveEpic.mutate(epic.id);
      else archiveEpic.mutate(epic.id);
    });
  };

  const order = useReorder(
    (epicsQuery.data ?? []).map((e) => e.id),
    visibleEpics.map((e) => e.id),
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
      subtitle="Organize work into epics, set priorities and adjust their order."
      action={<Button onClick={() => setShowCreate(!showCreate)}>{showCreate ? 'Cancel' : '+ Create epic'}</Button>}
    >
      {showCreate && (
        <Dialog
          title="Create epic"
          busy={createEpic.isPending}
          onClose={() => {
            setFormError('');
            setShowCreate(false);
          }}
        >
          <form onSubmit={submitCreate}>
            <div className="grid gap-4 md:grid-cols-2">
              <CountedField
                label="Title"
                className="text-sm font-semibold text-slate-700"
                maxLength={TITLE_MAX}
                value={createForm.title}
                onChange={(event) => setCreateForm((current) => ({ ...current, title: event.target.value }))}

                required
              />
              <label className="text-sm font-semibold text-slate-700">
                Priority
                <select
                  value={createForm.priority}
                  onChange={(event) =>
                    setCreateForm((current) => ({ ...current, priority: event.target.value as Priority }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                value={createForm.description}
                onChange={(event) => setCreateForm((current) => ({ ...current, description: event.target.value }))}

                rows={3}
              />
            </div>
            {formError && <ErrorMessage error={formError} />}
            {createEpic.error && <ErrorMessage error={createEpic.error} />}
            <Button type="submit" className="mt-4" disabled={createEpic.isPending}>
              {createEpic.isPending ? 'Creating…' : 'Create epic'}
            </Button>
          </form>
        </Dialog>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <label className="text-sm font-semibold text-slate-700">
          Priority
          <select
            value={priorityFilter}
            onChange={(event) => setPriorityFilter(event.target.value as 'all' | Priority)}
            className="ml-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="all">All priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(event) => setIncludeArchived(event.target.checked)}
          />
          Include archived
        </label>
      </div>

      {selectedEpic && (
        <Button variant="ghost" onClick={() => setParams({})}>
          Show all epics
        </Button>
      )}
      {requirements.isError && <p className="mb-4 text-sm text-amber-700">Requirement progress is unavailable.</p>}
      {epicsQuery.isLoading && <LoadingState label="Loading epics…" />}
      {epicsQuery.isError && <ErrorMessage error={epicsQuery.error} />}
      {epicsQuery.data && visibleEpics.length === 0 && (
        <EmptyState title="No epics loaded" description="Create an epic to begin." />
      )}

      <div className="space-y-3">
        {visibleEpics.map((epic, index) => {
          const children = byEpic.get(epic.id) ?? [];
          const verified = children.filter((item) => item.status === 'verified').length;
          return (
            <Card key={epic.id} {...order.row(epic.id)} className="p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      {...order.handle(epic.id)}
                      className="rounded bg-slate-100 px-1.5 text-slate-500"
                      aria-hidden="true"
                    >
                      ⠿
                    </span>
                    <p className="text-xs font-semibold text-blue-700">{epic.key}</p>
                  </div>
                  <h2 className="mt-1 font-semibold text-slate-900">{epic.title}</h2>
                  <p className="mt-1 text-sm text-slate-500">{epic.description || 'No description.'}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <PriorityBadge priority={epic.priority} />
                    {epic.archivedAt && (
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                        Archived
                      </span>
                    )}
                    <span className="text-xs text-slate-400">Updated {formatDateTime(epic.updatedAt)}</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    title="Move up"
                    disabled={reorderEpics.isPending || index === 0}
                    onClick={() => order.step(epic.id, -1)}
                  >
                    ↑
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    title="Move down"
                    disabled={reorderEpics.isPending || index === visibleEpics.length - 1}
                    onClick={() => order.step(epic.id, 1)}
                  >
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
              <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 text-sm">
                {requirements.isSuccess && (
                  <details className="min-w-0 flex-1" open={selectedEpic === epic.id}>
                    <summary className="text-sm font-medium text-slate-600">
                      {children.length} {children.length === 1 ? 'requirement' : 'requirements'} · {verified} verified
                    </summary>
                    {children.map((r) => (
                      <Link
                        key={r.id}
                        to={`/projects/${id}/requirements/${r.id}`}
                        className="mt-2 block break-words text-blue-700 hover:underline"
                      >
                        {r.key} · {r.title}
                      </Link>
                    ))}
                  </details>
                )}
                {!epic.archivedAt && (
                  <Link
                    className="ml-auto text-sm font-semibold text-blue-700"
                    to={`/projects/${id}/requirements?create=1&epic=${epic.id}`}
                  >
                    + Add requirement
                  </Link>
                )}
              </div>
              {children.length > 0 && (
                <progress
                  aria-label="Verified requirements"
                  value={verified}
                  max={children.length}
                  className="mt-3 h-1.5 w-full accent-emerald-500"
                />
              )}
            </Card>
          );
        })}
      </div>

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
            <div className="mt-4 grid gap-4 md:grid-cols-2">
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
                  value={editForm.priority}
                  onChange={(event) =>
                    setEditForm((current) => ({ ...current, priority: event.target.value as Priority }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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

      {(archiveEpic.error || unarchiveEpic.error || reorderEpics.error) && (
        <ErrorMessage error={archiveEpic.error ?? unarchiveEpic.error ?? reorderEpics.error} />
      )}
      {confirmation}
    </PageShell>
  );
}
