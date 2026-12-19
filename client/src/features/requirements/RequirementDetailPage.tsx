import { useReorder } from '../../components/ui/useReorder';
import { Dialog, useConfirmation } from '../../components/ui/Dialog';
import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import {
  TEXT_MAX,
  TITLE_MAX,
  PRIORITIES,
  reorderSchema,
  type AcceptanceCriterion,
  type Priority,
} from '@ripple/shared';
import { CountedField } from '../../components/ui/CountedField';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { Panel } from '../../components/ui/Panel';
import { PriorityBadge } from '../../components/ui/PriorityBadge';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../components/ui/formatDateTime';
import { useEpics } from '../epics/queries';
import { RunHistoryPanel } from '../runs/RunHistoryPanel';
import { RequirementTestsPanel } from '../test-cases/RequirementTestsPanel';
import {
  requirementInputSchemas,
  useArchiveRequirement,
  useCriteria,
  useCreateCriterion,
  useDeleteCriterion,
  useReorderCriteria,
  useRequirement,
  useUnarchiveRequirement,
  useUpdateCriterion,
  useUpdateRequirement,
} from './queries';

export function RequirementDetailPage() {
  const { ask, confirmation } = useConfirmation();
  const { projectId, requirementId } = useParams();
  const project = projectId ?? '';
  const requirement = requirementId ?? '';
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    epicId: '',
    title: '',
    description: '',
    priority: 'medium' as Priority,
  });
  const [showCriterionForm, setShowCriterionForm] = useState(false);
  const [editingCriterion, setEditingCriterion] = useState<AcceptanceCriterion | null>(null);
  const [criterionText, setCriterionText] = useState('');
  const [formError, setFormError] = useState('');

  const requirementQuery = useRequirement(project, requirement);
  const criteriaQuery = useCriteria(project, requirementQuery.data?.projectId === project ? requirement : '');
  const epicsQuery = useEpics(project, false);
  const updateRequirement = useUpdateRequirement(project);
  const archiveRequirement = useArchiveRequirement(project);
  const unarchiveRequirement = useUnarchiveRequirement(project);
  const createCriterion = useCreateCriterion(project, requirement);
  const updateCriterion = useUpdateCriterion(project);
  const deleteCriterion = useDeleteCriterion(project);
  const reorderCriteria = useReorderCriteria(project, requirement);

  const startEditing = () => {
    if (!requirementQuery.data) return;
    setEditForm({
      epicId: requirementQuery.data.epicId,
      title: requirementQuery.data.title,
      description: requirementQuery.data.description,
      priority: requirementQuery.data.priority,
    });
    setEditing(true);
  };

  const saveRequirement = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = requirementInputSchemas.update.safeParse(editForm);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid requirement');
      return;
    }
    setFormError('');
    updateRequirement.mutate(
      { requirementId: requirement, input: parsed.data },
      { onSuccess: () => setEditing(false) },
    );
  };

  const toggleArchive = () => {
    if (!requirementQuery.data) return;
    const archived = Boolean(requirementQuery.data.archivedAt);
    const message = archived
      ? 'Unarchive this requirement?'
      : 'Archive this requirement? It will be hidden from normal lists.';
    ask(archived ? 'Restore requirement' : 'Archive requirement', message, () => {
      if (archived) unarchiveRequirement.mutate(requirement);
      else archiveRequirement.mutate(requirement);
    });
  };

  const startCriterion = (criterion?: AcceptanceCriterion) => {
    setEditingCriterion(criterion ?? null);
    setCriterionText(criterion?.text ?? '');
    setShowCriterionForm(true);
  };

  const saveCriterion = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = requirementInputSchemas.criterion.safeParse({ text: criterionText });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid criterion');
      return;
    }
    setFormError('');
    if (editingCriterion) {
      updateCriterion.mutate(
        { criterionId: editingCriterion.id, input: parsed.data },
        {
          onSuccess: () => {
            setShowCriterionForm(false);
            setEditingCriterion(null);
          },
        },
      );
    } else {
      createCriterion.mutate(parsed.data, {
        onSuccess: () => {
          setShowCriterionForm(false);
          setCriterionText('');
        },
      });
    }
  };

  const removeCriterion = (criterion: AcceptanceCriterion) => {
    ask('Delete criterion', `Remove criterion ${criterion.position}? This cannot be undone.`, () =>
      deleteCriterion.mutate(criterion.id),
    );
  };

  const ids = (criteriaQuery.data ?? []).map((row) => row.id);
  const order = useReorder(ids, ids, reorderCriteria.isPending, (ordered) => {
    const parsed = reorderSchema.safeParse({ ids: ordered });
    if (parsed.success) reorderCriteria.mutate(parsed.data.ids);
  });
  const [panel, setPanel] = useState<'Tests' | 'History'>('Tests');
  if (!projectId || !requirementId) {
    return <ErrorMessage error={new Error('Project and requirement ids are required')} />;
  }
  if (requirementQuery.isLoading || criteriaQuery.isLoading) {
    return <LoadingState label="Loading requirement…" />;
  }
  if (requirementQuery.isError) return <ErrorMessage error={requirementQuery.error} />;
  if (criteriaQuery.isError) return <ErrorMessage error={criteriaQuery.error} />;
  if (!requirementQuery.data || requirementQuery.data.projectId !== project)
    return <ErrorMessage error={new Error('Requirement not found')} />;

  const requirementData = requirementQuery.data;
  const criteria = criteriaQuery.data ?? [];
  const epics = epicsQuery.data ?? [];
  const archived = Boolean(requirementData.archivedAt);

  return (
    <PageShell
      title="Requirement detail"
      subtitle={
        requirementData.key + ' · ' + (epics.find((e) => e.id === requirementData.epicId)?.title ?? 'Requirement')
      }
      action={
        <div className="flex gap-2">
          <Button variant="secondary" disabled={archived} onClick={startEditing}>
            Edit
          </Button>
          <Button
            variant={archived ? 'secondary' : 'danger'}
            disabled={archiveRequirement.isPending || unarchiveRequirement.isPending}
            onClick={toggleArchive}
          >
            {archived ? 'Unarchive' : 'Archive'}
          </Button>
        </div>
      }
    >
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm font-medium text-slate-500">{requirementData.key}</p>
          <StatusBadge status={requirementData.status} />
          <PriorityBadge priority={requirementData.priority} />
          {archived && (
            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">Archived</span>
          )}
        </div>
        <h2 className="mt-2 text-xl font-semibold text-slate-900">{requirementData.title}</h2>
        <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-5">
          <h3 className="text-sm font-semibold text-slate-900">Description</h3>
          <p className="mt-2 text-sm text-slate-600">{requirementData.description || 'No description.'}</p>
          <p className="mt-2 text-xs text-slate-500">
            Created {formatDateTime(requirementData.createdAt)} · Updated {formatDateTime(requirementData.updatedAt)}
          </p>
        </div>
      </div>

      {editing && (
        <Dialog
          title="Edit requirement"
          busy={updateRequirement.isPending}
          onClose={() => {
            setFormError('');
            setEditing(false);
          }}
        >
          <form onSubmit={saveRequirement}>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700">
                Epic
                <select
                  value={editForm.epicId}
                  onChange={(event) => setEditForm((current) => ({ ...current, epicId: event.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                >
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
                  value={editForm.priority}
                  onChange={(event) =>
                    setEditForm((current) => ({ ...current, priority: event.target.value as Priority }))
                  }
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
                value={editForm.title}
                onChange={(event) => setEditForm((current) => ({ ...current, title: event.target.value }))}

                required
              />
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
            {updateRequirement.error && <ErrorMessage error={updateRequirement.error} />}
            <div className="mt-4 flex gap-2">
              <Button type="submit" disabled={updateRequirement.isPending}>
                {updateRequirement.isPending ? 'Saving…' : 'Save'}
              </Button>
              <Button variant="secondary" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Panel
            title="Acceptance criteria"
            action={
              <Button size="sm" onClick={() => startCriterion()}>
                + Add criterion
              </Button>
            }
          >
            {criteria.length === 0 && (
              <EmptyState title="No criteria loaded" description="Add an acceptance criterion." />
            )}
            <div className="space-y-3">
              {criteria.map((criterion, index) => (
                <div
                  key={criterion.id}
                  {...order.row(criterion.id)}
                  className="flex flex-wrap items-center gap-3 rounded-lg border border-slate-200 px-4 py-3"
                >
                  <span
                    {...order.handle(criterion.id)}
                    className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600"
                  >
                    {criterion.position}
                  </span>
                  <p className="min-w-0 flex-1 basis-40 text-sm text-slate-700">{criterion.text}</p>
                  <Button
                    variant="secondary"
                    size="sm"
                    title="Move up"
                    disabled={reorderCriteria.isPending || index === 0}
                    onClick={() => order.step(criterion.id, -1)}
                  >
                    ↑
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    title="Move down"
                    disabled={reorderCriteria.isPending || index === criteria.length - 1}
                    onClick={() => order.step(criterion.id, 1)}
                  >
                    ↓
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => startCriterion(criterion)}>
                    Edit
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => removeCriterion(criterion)}>
                    Delete
                  </Button>
                </div>
              ))}
            </div>
          </Panel>
          <div className="flex gap-2 border-b border-slate-200 pb-2" role="group" aria-label="Related activity">
            {(['Tests', 'History'] as const).map((item) => (
              <Button
                key={item}
                aria-pressed={panel === item}
                variant={panel === item ? 'ghost' : 'secondary'}
                onClick={() => setPanel(item)}
              >
                {item === 'Tests' ? 'Linked tests' : 'Execution history'}
              </Button>
            ))}
          </div>
          {panel === 'Tests' ? (
            <RequirementTestsPanel projectId={project} requirementId={requirement} />
          ) : (
            <RunHistoryPanel projectId={project} requirementId={requirement} />
          )}
        </div>
        <div className="space-y-5">
          <Panel title="Traceability">
            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Project</dt>
                <dd className="font-medium text-blue-700">
                  <Link to={`/projects/${project}`}>Open project →</Link>
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Epic</dt>
                <dd className="font-medium text-slate-900">
                  {epics.find((epic) => epic.id === requirementData.epicId)?.title ?? requirementData.epicId}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Requirement</dt>
                <dd className="font-medium text-slate-900">{requirementData.key}</dd>
              </div>
            </dl>
          </Panel>
        </div>
      </div>

      {showCriterionForm && (
        <Dialog
          title={editingCriterion ? 'Edit acceptance criterion' : 'Add acceptance criterion'}
          busy={createCriterion.isPending || updateCriterion.isPending}
          onClose={() => {
            setFormError('');
            setShowCriterionForm(false);
          }}
        >
          <form onSubmit={saveCriterion}>
            <CountedField
              label="Criterion text"
              className="mt-4 block text-sm font-semibold text-slate-700"
              maxLength={TEXT_MAX}
              value={criterionText}
              onChange={(event) => setCriterionText(event.target.value)}

              rows={3}
              required
            />
            {formError && <ErrorMessage error={formError} />}
            {(createCriterion.error || updateCriterion.error) && (
              <ErrorMessage error={createCriterion.error ?? updateCriterion.error} />
            )}
            <div className="mt-4 flex gap-2">
              <Button type="submit" disabled={createCriterion.isPending || updateCriterion.isPending}>
                {editingCriterion ? 'Save criterion' : 'Add criterion'}
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  setShowCriterionForm(false);
                  setEditingCriterion(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        </Dialog>
      )}

      {(archiveRequirement.error || unarchiveRequirement.error || deleteCriterion.error || reorderCriteria.error) && (
        <ErrorMessage
          error={
            archiveRequirement.error ?? unarchiveRequirement.error ?? deleteCriterion.error ?? reorderCriteria.error
          }
        />
      )}

      <Link to={`/projects/${project}/requirements`} className="mt-5 inline-block text-sm font-semibold text-blue-700">
        ← Back to requirements
      </Link>
      {confirmation}
    </PageShell>
  );
}
