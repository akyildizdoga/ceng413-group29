import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Link } from 'react-router';
import type { Sprint, SprintState } from '@ripple/shared';
import { statusRefetchInterval } from '../../api/useStatusQuery';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { Panel } from '../../components/ui/Panel';
import { ManageSprintRequirements } from './ManageSprintRequirements';
import { useProjects } from '../projects/queries';
import { SprintStatusBoard } from './SprintBoardPage';
import { SprintForm } from './SprintForm';
import { SprintStateBadge } from './SprintStateBadge';
import { sprintBoardQuery, sprintsQuery, useCreateSprint, useSprintBoard } from './queries';

type WorkspaceSprint = { sprint: Sprint; projectId: string; projectKey: string; projectName: string };

/** Workspace-level sprint list and board, so the Sprints navigation opens the working view directly. */
export function WorkspaceSprintsPage() {
  const projects = useProjects(false);
  const activeProjects = projects.data ?? [];
  const [projectId, setProjectId] = useState('');
  const [selectedSprintId, setSelectedSprintId] = useState('');
  const [stateFilter, setStateFilter] = useState<SprintState | 'all'>('all');
  const selectedProjectId =
    activeProjects.find((project) => project.id === projectId)?.id ?? activeProjects[0]?.id ?? '';
  const create = useCreateSprint(selectedProjectId);
  const [formVersion, setFormVersion] = useState(0);

  const sprintQueries = useQueries({ queries: activeProjects.map((project) => sprintsQuery(project.id)) });
  const sprints: WorkspaceSprint[] = sprintQueries.flatMap((query, index) => {
    const project = activeProjects[index];
    return (query.data ?? []).map((sprint) => ({
      sprint,
      projectId: project!.id,
      projectKey: project!.key,
      projectName: project!.name,
    }));
  });
  const sortedSprints = [...sprints].sort(
    (a, b) => a.projectKey.localeCompare(b.projectKey) || a.sprint.startDate.localeCompare(b.sprint.startDate),
  );
  const boardSummaries = useQueries({
    queries: sortedSprints.map(({ projectId: id, sprint }) => ({
      ...sprintBoardQuery(id, sprint.id),
      refetchInterval: statusRefetchInterval,
      refetchIntervalInBackground: false,
    })),
  });
  const defaultBoardSprint =
    sortedSprints.find(({ sprint }) => sprint.state === 'active') ??
    sortedSprints.find(({ sprint }) => sprint.state === 'planned') ??
    sortedSprints[0];
  const boardSprint = sortedSprints.find(({ sprint }) => sprint.id === selectedSprintId) ?? defaultBoardSprint;
  const board = useSprintBoard(boardSprint?.projectId ?? '', boardSprint?.sprint.id ?? '');
  const visibleSprints = sortedSprints.filter(({ sprint }) => stateFilter === 'all' || sprint.state === stateFilter);
  const loading = projects.isPending || sprintQueries.some((query) => query.isPending);
  const error = projects.error ?? sprintQueries.find((query) => query.error)?.error;

  return (
    <PageShell title="Sprints" subtitle="Create and list project sprints with goals and date ranges.">
      <div className="space-y-5">
        <Panel title="Add New Sprint">
          <div className="mb-4 max-w-sm">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Project
              <select
                aria-label="Project for new sprint"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                value={selectedProjectId}
                onChange={(event) => setProjectId(event.target.value)}
                disabled={!activeProjects.length}
              >
                {activeProjects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.key} — {project.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <SprintForm
            key={`${formVersion}-${selectedProjectId}`}
            label="Create sprint"
            submitLabel="Save sprint"
            pending={create.isPending}
            disabled={!selectedProjectId}
            error={create.error}
            showCancel={false}
            onCancel={() => undefined}
            onSubmit={(values) => {
              if (!selectedProjectId) return;
              create.mutate(values, { onSuccess: () => setFormVersion((version) => version + 1) });
            }}
          />
        </Panel>

        {loading && <LoadingState label="Loading sprints…" />}
        {error && <ErrorMessage error={error} />}
        {!loading && !error && (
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
            {!activeProjects.length ? (
              <EmptyState title="No projects yet" description="Create a project before adding a sprint." />
            ) : !sortedSprints.length ? (
              <EmptyState
                title="No sprints yet"
                description="Create the first sprint to plan which requirements to deliver."
              />
            ) : !visibleSprints.length ? (
              <p className="py-3 text-sm text-slate-500 dark:text-slate-400">No sprints with this status.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] border-collapse text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th scope="col" className="px-3 py-3 font-semibold">
                        Project
                      </th>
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
                    {visibleSprints.map(({ sprint, projectId: id, projectKey, projectName }) => {
                      const index = sortedSprints.findIndex((row) => row.sprint.id === sprint.id);
                      const counts = boardSummaries[index]?.data?.progress.counts;
                      const summary = counts
                        ? [
                            counts.no_tests ? `${counts.no_tests} no tests` : '',
                            counts.waiting ? `${counts.waiting} waiting` : '',
                            counts.failed ? `${counts.failed} failed` : '',
                            counts.verified ? `${counts.verified} verified` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ') || 'No requirements'
                        : boardSummaries[index]?.isPending
                          ? 'Loading…'
                          : 'Unavailable';
                      return (
                        <tr key={sprint.id} className="align-top hover:bg-blue-50/60 dark:hover:bg-slate-800/60">
                          <td className="px-3 py-4">
                            <div className="font-medium">{projectKey}</div>
                            <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{projectName}</div>
                          </td>
                          <td className="px-3 py-4">
                            <Link
                              to={`/projects/${id}/sprints/${sprint.id}`}
                              className="font-semibold text-blue-700 hover:underline dark:text-blue-300"
                            >
                              {sprint.name}
                            </Link>
                            {sprint.goal && (
                              <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">{sprint.goal}</p>
                            )}
                          </td>
                          <td className="px-3 py-4">
                            <SprintStateBadge state={sprint.state} />
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 text-slate-600 dark:text-slate-400">
                            {sprint.startDate}
                          </td>
                          <td className="whitespace-nowrap px-3 py-4 text-slate-600 dark:text-slate-400">
                            {sprint.endDate}
                          </td>
                          <td className="px-3 py-4 text-slate-600 dark:text-slate-300">{summary}</td>
                        </tr>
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
              <div className="flex flex-wrap items-center justify-end gap-3">
                <label className="flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300">
                  <span>Sprint</span>
                  <select
                    aria-label="Sprint"
                    className="max-w-[280px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    value={boardSprint.sprint.id}
                    onChange={(event) => setSelectedSprintId(event.target.value)}
                  >
                    {sortedSprints.map(({ sprint, projectKey }) => (
                      <option key={sprint.id} value={sprint.id}>
                        {projectKey} · {sprint.name} · {sprint.state}
                      </option>
                    ))}
                  </select>
                </label>
                {boardSprint.sprint.state !== 'completed' && (
                  <ManageSprintRequirements projectId={boardSprint.projectId} sprintId={boardSprint.sprint.id} />
                )}
              </div>
            }
          >
            <SprintStatusBoard query={board} />
          </Panel>
        )}
      </div>
    </PageShell>
  );
}
