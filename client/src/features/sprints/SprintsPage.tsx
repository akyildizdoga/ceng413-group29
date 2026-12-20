import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import type { Sprint, SprintState } from '@ripple/shared';
import { statusRefetchInterval } from '../../api/useStatusQuery';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { Panel } from '../../components/ui/Panel';
import { sprintBoardQuery, useCreateSprint, useSprintBoard, useSprints } from './queries';
import { SprintStatusBoard } from './SprintBoardPage';
import { SprintForm } from './SprintForm';
import { SprintStateBadge } from './SprintStateBadge';

// Sprint list and creation (FR-14, FR-17). Owner: stream A.

export function SprintsPage() {
  const { projectId = '' } = useParams();
  const sprints = useSprints(projectId);
  const defaultSprint =
    sprints.data?.find((sprint) => sprint.state === 'active') ??
    sprints.data?.find((sprint) => sprint.state === 'planned') ??
    sprints.data?.[0];
  const [selectedSprintId, setSelectedSprintId] = useState('');
  const [stateFilter, setStateFilter] = useState<SprintState | 'all'>('all');
  const boardSprint = sprints.data?.find((sprint) => sprint.id === selectedSprintId) ?? defaultSprint;
  const visibleSprints = (sprints.data ?? []).filter((sprint) => stateFilter === 'all' || sprint.state === stateFilter);
  const board = useSprintBoard(projectId, boardSprint?.id ?? '');
  const boardSummaries = useQueries({
    queries: (sprints.data ?? []).map((sprint) => ({
      ...sprintBoardQuery(projectId, sprint.id),
      refetchInterval: statusRefetchInterval,
      refetchIntervalInBackground: false,
    })),
  });
  const create = useCreateSprint(projectId);
  const [formVersion, setFormVersion] = useState(0);

  return (
    <PageShell title="Sprints" subtitle="Create and list project sprints with goals and date ranges.">
      <div className="space-y-5">
        <Panel title="Add New Sprint">
          <SprintForm
            key={formVersion}
            label="Create sprint"
            submitLabel="Save sprint"
            pending={create.isPending}
            error={create.error}
            showCancel={false}
            onCancel={() => undefined}
            onSubmit={(values) => create.mutate(values, { onSuccess: () => setFormVersion((version) => version + 1) })}
          />
        </Panel>

        {sprints.isPending && <LoadingState label="Loading sprints…" />}
        {sprints.isError && <ErrorMessage error={sprints.error} />}
        {sprints.isSuccess && (
          <Panel
            title="Sprint List"
            action={
              <label className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
                <span>Status</span>
                <select
                  aria-label="Filter sprints by status"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  value={stateFilter}
                  onChange={(event) => setStateFilter(event.target.value as SprintState | 'all')}
                >
                  <option value="all">All statuses</option>
                  <option value="planned">Planned</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                </select>
              </label>
            }
          >
            {sprints.data.length === 0 ? (
              <EmptyState
                title="No sprints yet"
                description="Create the first sprint to plan which requirements to deliver."
              />
            ) : visibleSprints.length === 0 ? (
              <p className="py-3 text-sm text-slate-500 dark:text-slate-400">No sprints with this status.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th scope="col" className="px-3 py-3 font-semibold">
                        Sprint
                      </th>
                      <th scope="col" className="px-3 py-3 font-semibold">
                        State
                      </th>
                      <th scope="col" className="px-3 py-3 font-semibold">
                        Start
                      </th>
                      <th scope="col" className="px-3 py-3 font-semibold">
                        End
                      </th>
                      <th scope="col" className="px-3 py-3 font-semibold">
                        Progress
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {visibleSprints.map((sprint) => {
                      const index = sprints.data!.findIndex((item) => item.id === sprint.id);
                      return (
                        <SprintRow
                          key={sprint.id}
                          projectId={projectId}
                          sprint={sprint}
                          board={boardSummaries[index]?.data}
                          loading={boardSummaries[index]?.isPending ?? true}
                        />
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        )}

        {boardSprint && (
          <Panel
            title="Sprint board"
            action={
              <label className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
                <span>Sprint</span>
                <select
                  aria-label="Sprint"
                  className="max-w-[240px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  value={boardSprint.id}
                  onChange={(event) => setSelectedSprintId(event.target.value)}
                >
                  {sprints.data!.map((sprint) => (
                    <option key={sprint.id} value={sprint.id}>
                      {sprint.name} · {sprint.state[0]!.toUpperCase() + sprint.state.slice(1)}
                    </option>
                  ))}
                </select>
              </label>
            }
          >
            <SprintStatusBoard query={board} />
          </Panel>
        )}
      </div>
    </PageShell>
  );
}

function SprintRow({
  projectId,
  sprint,
  board,
  loading,
}: {
  projectId: string;
  sprint: Sprint;
  board: ReturnType<typeof useSprintBoard>['data'];
  loading: boolean;
}) {
  const progress = board?.progress.counts;
  const summary = progress
    ? [
        progress.no_tests ? `${progress.no_tests} no tests` : '',
        progress.waiting ? `${progress.waiting} waiting` : '',
        progress.failed ? `${progress.failed} failed` : '',
        progress.verified ? `${progress.verified} verified` : '',
      ]
        .filter(Boolean)
        .join(' · ') || 'No requirements'
    : loading
      ? 'Loading…'
      : 'Unavailable';
  return (
    <tr className="align-top hover:bg-blue-50/60 dark:hover:bg-slate-800/60">
      <td className="px-3 py-4">
        <Link
          to={`/projects/${projectId}/sprints/${sprint.id}`}
          className="font-semibold text-slate-900 hover:text-blue-700 dark:text-slate-100 dark:hover:text-blue-300"
        >
          {sprint.name}
        </Link>
        {sprint.goal && <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">{sprint.goal}</p>}
      </td>
      <td className="px-3 py-4">
        <SprintStateBadge state={sprint.state} />
      </td>
      <td className="whitespace-nowrap px-3 py-4 text-slate-600 dark:text-slate-400">{sprint.startDate}</td>
      <td className="whitespace-nowrap px-3 py-4 text-slate-600 dark:text-slate-400">{sprint.endDate}</td>
      <td className="px-3 py-4">
        <span className="text-slate-600 dark:text-slate-300">{summary}</span>
      </td>
    </tr>
  );
}
