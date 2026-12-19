import { useState } from 'react';
import { Link, useParams } from 'react-router';
import type { Sprint, SprintState } from '@ripple/shared';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { Panel } from '../../components/ui/Panel';
import { useCreateSprint, useSprints } from './queries';
import { SprintForm } from './SprintForm';
import { SprintStateBadge, formatSprintDates } from './SprintStateBadge';

// Sprint list and creation (FR-14, FR-17). Owner: stream A.

const groups: { state: SprintState; title: string }[] = [
  { state: 'active', title: 'Active' },
  { state: 'planned', title: 'Planned' },
  { state: 'completed', title: 'Completed' },
];

export function SprintsPage() {
  const { projectId = '' } = useParams();
  const sprints = useSprints(projectId);
  const create = useCreateSprint(projectId);
  const [creating, setCreating] = useState(false);

  const openForm = () => {
    create.reset();
    setCreating(true);
  };

  return (
    <PageShell
      title="Sprints"
      subtitle="Plan sprints, start the active one and complete it when the work is done."
      action={
        <Button onClick={openForm} disabled={creating}>
          + Create sprint
        </Button>
      }
    >
      {creating && (
        <div className="mb-6">
          <SprintForm
            label="Create sprint"
            submitLabel="Create sprint"
            pending={create.isPending}
            error={create.error}
            onCancel={() => setCreating(false)}
            onSubmit={(values) => create.mutate(values, { onSuccess: () => setCreating(false) })}
          />
        </div>
      )}

      {sprints.isPending && <LoadingState label="Loading sprints…" />}
      {sprints.isError && <ErrorMessage error={sprints.error} />}
      {sprints.data && sprints.data.length === 0 && (
        <EmptyState
          title="No sprints yet"
          description="Create the first sprint to plan which requirements to deliver."
        />
      )}
      {sprints.data && sprints.data.length > 0 && (
        <div className="space-y-5">
          {groups.map(({ state, title }) => {
            const inGroup = sprints.data.filter((sprint) => sprint.state === state);
            if (inGroup.length === 0) return null;
            return (
              <Panel key={state} title={title}>
                <ul className="divide-y divide-slate-200" aria-label={`${title} sprints`}>
                  {inGroup.map((sprint) => (
                    <SprintRow key={sprint.id} projectId={projectId} sprint={sprint} />
                  ))}
                </ul>
              </Panel>
            );
          })}
        </div>
      )}
    </PageShell>
  );
}

function SprintRow({ projectId, sprint }: { projectId: string; sprint: Sprint }) {
  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <Link
          to={`/projects/${projectId}/sprints/${sprint.id}`}
          className="font-semibold text-slate-900 hover:text-blue-700"
        >
          {sprint.name}
        </Link>
        {sprint.goal && <p className="mt-1 truncate text-sm text-slate-500">{sprint.goal}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-3 text-sm text-slate-500">
        <span>{formatSprintDates(sprint.startDate, sprint.endDate)}</span>
        <SprintStateBadge state={sprint.state} />
      </div>
    </li>
  );
}
