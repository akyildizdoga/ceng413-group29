import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  REQUIREMENT_STATUSES,
  REQUIREMENT_STATUS_LABELS,
  type RequirementStatus,
  type Sprint,
  type SprintBoard,
} from '@ripple/shared';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { Panel } from '../../components/ui/Panel';
import { PriorityBadge } from '../../components/ui/PriorityBadge';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useEpics } from '../epics/queries';
import { RunHistoryPanel } from '../runs/RunHistoryPanel';
import { completionWarning } from './completionWarning';
import { ManageSprintRequirements } from './ManageSprintRequirements';
import {
  useCompleteSprint,
  useDeleteSprint,
  useRemoveSprintRequirement,
  useSprint,
  useSprintBoard,
  useSprintRequirements,
  useStartSprint,
  useUpdateSprint,
} from './queries';
import { SprintForm } from './SprintForm';
import { SprintStateBadge, formatSprintDates } from './SprintStateBadge';

// Sprint detail and live board: FR-14 - FR-17, FR-22, FR-23. Owner: stream A.

type Confirming = 'complete' | 'delete' | null;

const healthLabels = {
  empty: 'Empty',
  in_progress: 'In progress',
  at_risk: 'At risk',
  all_verified: 'All verified',
} as const;

export function SprintBoardPage() {
  const { projectId = '', sprintId = '' } = useParams();
  const navigate = useNavigate();
  const sprint = useSprint(projectId, sprintId);
  const requirements = useSprintRequirements(projectId, sprintId);
  const board = useSprintBoard(projectId, sprintId);
  const update = useUpdateSprint(projectId, sprintId);
  const start = useStartSprint(projectId, sprintId);
  const complete = useCompleteSprint(projectId, sprintId);
  const remove = useDeleteSprint(projectId, sprintId, () => void navigate(`/projects/${projectId}/sprints`));
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState<Confirming>(null);

  const actionError = start.error ?? complete.error ?? remove.error;
  const resetActions = () => {
    start.reset();
    complete.reset();
    remove.reset();
  };
  const askToComplete = () => {
    resetActions();
    setConfirming('complete');
    // The warning must reflect the statuses as they are now, not the last poll.
    void requirements.refetch();
  };

  const data = sprint.data;
  return (
    <PageShell
      title="Sprint board"
      subtitle={data ? data.name : 'Sprint details'}
      action={
        data && !editing && !confirming ? (
          <SprintActions
            sprint={data}
            projectId={projectId}
            starting={start.isPending}
            onEdit={() => {
              update.reset();
              setEditing(true);
            }}
            onStart={() => {
              resetActions();
              start.mutate();
            }}
            onComplete={askToComplete}
            onDelete={() => {
              resetActions();
              setConfirming('delete');
            }}
          />
        ) : undefined
      }
    >
      <p className="mb-5 text-sm">
        <Link to={`/projects/${projectId}/sprints`} className="font-medium text-blue-700 hover:underline">
          ← All sprints
        </Link>
      </p>

      {sprint.isPending && <LoadingState label="Loading sprint…" />}
      {sprint.isError && <ErrorMessage error={sprint.error} />}

      {data && (
        <div className="space-y-5">
          {actionError ? <ErrorMessage error={actionError} /> : null}

          {confirming === 'complete' && (
            <CompleteConfirmation
              requirements={requirements}
              pending={complete.isPending}
              onConfirm={() => complete.mutate(undefined, { onSuccess: () => setConfirming(null) })}
              onCancel={() => setConfirming(null)}
            />
          )}
          {confirming === 'delete' && (
            <Confirmation
              title={`Delete sprint "${data.name}"?`}
              text="The sprint and its requirement list are removed. The requirements themselves are kept."
              confirmLabel="Delete sprint"
              danger
              pending={remove.isPending}
              onConfirm={() => remove.mutate()}
              onCancel={() => setConfirming(null)}
            />
          )}

          {editing ? (
            <SprintForm
              label="Edit sprint"
              submitLabel="Save changes"
              initial={{ name: data.name, goal: data.goal, startDate: data.startDate, endDate: data.endDate }}
              pending={update.isPending}
              error={update.error}
              onCancel={() => setEditing(false)}
              onSubmit={(values) => update.mutate(values, { onSuccess: () => setEditing(false) })}
            />
          ) : (
            <SprintSummary sprint={data} />
          )}

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            <SprintStatusBoard query={board} />
            <div className="space-y-5">
              <RequirementsPanel projectId={projectId} sprint={data} requirements={requirements} />
              <RunHistoryPanel projectId={projectId} sprintId={sprintId} />
            </div>
          </div>
        </div>
      )}
    </PageShell>
  );
}

export function SprintStatusBoard({ query }: { query: ReturnType<typeof useSprintBoard> }) {
  const epics = useEpics(query.data?.sprint.projectId ?? '', true);
  if (query.isPending) return <LoadingState label="Loading sprint board…" />;
  if (query.isError) return <ErrorMessage error={query.error} />;
  const board = query.data;
  if (!board) return null;

  return (
    <section
      className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
      aria-label="Sprint board columns"
    >
      <h2 className="mb-3 font-semibold text-slate-900 dark:text-slate-100">{board.sprint.name}</h2>
      <div
        className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300"
        aria-label="Sprint progress summary"
        aria-live="polite"
      >
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          {board.progress.verifiedPercent}% verified
        </span>
        <span>{healthLabels[board.progress.health]}</span>
        <span>{board.progress.total} requirements</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
        {REQUIREMENT_STATUSES.map((status) => (
          <SprintStatusColumn key={status} board={board} epics={epics.data ?? []} status={status} />
        ))}
      </div>
    </section>
  );
}

function SprintStatusColumn({
  board,
  epics,
  status,
}: {
  board: SprintBoard;
  epics: ReturnType<typeof useEpics>['data'];
  status: RequirementStatus;
}) {
  const requirements = board.requirements.filter((requirement) => requirement.status === status);
  const tone = {
    no_tests: {
      panel: 'border-t-slate-400 dark:border-t-slate-500',
      header: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
      count: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-100',
    },
    waiting: {
      panel: 'border-t-amber-500 dark:border-t-amber-400',
      header: 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-200',
      count: 'bg-amber-400 text-amber-950 dark:bg-amber-500 dark:text-amber-950',
    },
    failed: {
      panel: 'border-t-red-500 dark:border-t-red-400',
      header: 'bg-red-50 text-red-800 dark:bg-red-950/50 dark:text-red-200',
      count: 'bg-red-500 text-white dark:bg-red-500 dark:text-white',
    },
    verified: {
      panel: 'border-t-emerald-500 dark:border-t-emerald-400',
      header: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200',
      count: 'bg-emerald-500 text-white dark:bg-emerald-500 dark:text-white',
    },
  }[status];
  return (
    <section
      aria-label={`${REQUIREMENT_STATUS_LABELS[status]} requirements`}
      className={`min-w-0 rounded-lg border border-t-4 border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-950 ${tone.panel}`}
    >
      <h3
        className={`flex items-center justify-between gap-2 rounded-t-md px-4 py-3 text-sm font-semibold ${tone.header}`}
      >
        {REQUIREMENT_STATUS_LABELS[status].replace('No Tests', 'No tests')}
        <span className={`rounded-full px-2.5 py-1 text-xs ${tone.count}`}>{board.progress.counts[status]}</span>
      </h3>
      {requirements.length ? (
        <ul className="space-y-2 p-3">
          {requirements.map((requirement) => (
            <li key={requirement.id}>
              <Link
                to={`/projects/${requirement.projectId}/requirements/${requirement.id}`}
                className="block rounded-lg border border-slate-200 bg-white p-3 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-blue-700"
              >
                <span className="block text-xs font-medium text-blue-700 dark:text-blue-300">{requirement.key}</span>
                <span className="mt-1 block break-words text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {requirement.title}
                </span>
                <span className="mt-2 block">
                  <PriorityBadge priority={requirement.priority} />
                </span>
                <span className="mt-2 block text-xs text-slate-500 dark:text-slate-400">
                  Epic: {epics?.find((epic) => epic.id === requirement.epicId)?.title ?? '—'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="p-4 text-xs text-slate-500 dark:text-slate-400">No requirements</p>
      )}
    </section>
  );
}

function SprintActions({
  sprint,
  projectId,
  starting,
  onEdit,
  onStart,
  onComplete,
  onDelete,
}: {
  sprint: Sprint;
  projectId: string;
  starting: boolean;
  onEdit: () => void;
  onStart: () => void;
  onComplete: () => void;
  onDelete: () => void;
}) {
  if (sprint.state === 'completed') return null;
  return (
    <div className="flex flex-wrap gap-2">
      <ManageSprintRequirements projectId={projectId} sprintId={sprint.id} />
      <Button variant="secondary" onClick={onEdit}>
        Edit
      </Button>
      {sprint.state === 'planned' && (
        <>
          <Button variant="danger" onClick={onDelete}>
            Delete
          </Button>
          <Button onClick={onStart} disabled={starting}>
            {starting ? 'Starting…' : 'Start sprint'}
          </Button>
        </>
      )}
      {sprint.state === 'active' && <Button onClick={onComplete}>Complete sprint</Button>}
    </div>
  );
}

function SprintSummary({ sprint }: { sprint: Sprint }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5" aria-label="Sprint summary">
      <div className="flex flex-wrap items-center gap-3">
        <SprintStateBadge state={sprint.state} />
        <span className="text-sm text-slate-500">{formatSprintDates(sprint.startDate, sprint.endDate)}</span>
      </div>
      <p className="mt-3 text-sm text-slate-700">{sprint.goal || 'No goal set.'}</p>
      {sprint.state === 'completed' && (
        <p className="mt-3 text-sm text-slate-500">This sprint is completed and can no longer be changed.</p>
      )}
    </section>
  );
}

type RequirementsQuery = ReturnType<typeof useSprintRequirements>;

function RequirementsPanel({
  projectId,
  sprint,
  requirements,
}: {
  projectId: string;
  sprint: Sprint;
  requirements: RequirementsQuery;
}) {
  const remove = useRemoveSprintRequirement(projectId, sprint.id);
  const editable = sprint.state !== 'completed';

  return (
    <Panel title="Requirements">
      {requirements.isPending && <LoadingState label="Loading requirements…" />}
      {requirements.isError && <ErrorMessage error={requirements.error} />}
      {remove.error ? (
        <div className="mb-3">
          <ErrorMessage error={remove.error} />
        </div>
      ) : null}
      {requirements.data && requirements.data.length === 0 && (
        <EmptyState title="No requirements in this sprint" description="Add requirements to plan this sprint's work." />
      )}
      {requirements.data && requirements.data.length > 0 && (
        <ul className="divide-y divide-slate-200" aria-label="Sprint requirements">
          {requirements.data.map((requirement) => (
            <li key={requirement.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <Link
                  to={`/projects/${projectId}/requirements/${requirement.id}`}
                  className="text-sm font-semibold text-slate-900 hover:text-blue-700"
                >
                  {requirement.key} · {requirement.title}
                </Link>
                {requirement.archivedAt && <span className="ml-2 text-xs text-slate-500">(archived)</span>}
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <StatusBadge status={requirement.status} />
                {editable && (
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Remove ${requirement.key}`}
                    disabled={remove.isPending && remove.variables === requirement.id}
                    onClick={() => remove.mutate(requirement.id)}
                  >
                    Remove
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/**
 * E14: completing with unfinished items is allowed, with a warning built from the current statuses.
 * Confirming waits for the fresh statuses; if they cannot be loaded, the warning says so instead of
 * assuming everything is verified.
 */
function CompleteConfirmation({
  requirements,
  pending,
  onConfirm,
  onCancel,
}: {
  requirements: RequirementsQuery;
  pending: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const checking = requirements.isFetching;
  return (
    <Confirmation
      title="Complete this sprint?"
      text={
        checking
          ? 'Checking the current requirement statuses…'
          : completionWarning(requirements.isError ? undefined : requirements.data)
      }
      confirmLabel="Complete sprint"
      pending={pending}
      confirmDisabled={checking}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}

function Confirmation({
  title,
  text,
  confirmLabel,
  danger = false,
  pending,
  confirmDisabled = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  text: string;
  confirmLabel: string;
  danger?: boolean;
  pending: boolean;
  confirmDisabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <section
      role="alertdialog"
      aria-label={title}
      className="rounded-xl border border-amber-200 bg-amber-50 p-5 text-sm text-slate-800"
    >
      <h2 className="font-semibold text-slate-900">{title}</h2>
      <p className="mt-2">{text}</p>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} disabled={pending || confirmDisabled} onClick={onConfirm}>
          {pending ? 'Working…' : confirmLabel}
        </Button>
      </div>
    </section>
  );
}
