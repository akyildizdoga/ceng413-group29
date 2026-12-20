import { useQueries } from '@tanstack/react-query';
import { useProject } from '../projects/queries';
import { epicsQuery } from '../epics/queries';
import { sprintBoardQuery, sprintsQuery } from '../sprints/queries';
import { statusRefetchInterval } from '../../api/useStatusQuery';
import { formatDateTime } from '../../components/ui/formatDateTime';
import { Link, useNavigate, useParams } from 'react-router';
import { projectPath } from '../../app/projectSections';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { PageHeader } from '../../components/ui/PageHeader';

import { RequirementStatusCard, useDashboardRequirements } from './RequirementStatusCard';
import { dashboardTestCasesQuery } from './queries';
import { TestCaseStatusCard } from './TestCaseStatusCard';

const healthLabels = {
  empty: 'Empty',
  in_progress: 'In progress',
  at_risk: 'At risk',
  all_verified: 'All verified',
} as const;

export function ProjectDashboardPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const project = useProject(projectId ?? '');
  const summary = useDashboardRequirements(projectId);
  const epicLists = useQueries({ queries: summary.ids.map((id) => epicsQuery(id, false)) });
  const sprintLists = useQueries({
    queries: summary.ids.map((id) => ({
      ...sprintsQuery(id),
      refetchInterval: statusRefetchInterval,
      refetchIntervalInBackground: false,
    })),
  });
  const testCaseLists = useQueries({
    queries: summary.ids.map((id) => ({
      ...dashboardTestCasesQuery(id),
      refetchInterval: statusRefetchInterval,
      refetchIntervalInBackground: false,
    })),
  });
  const epics =
    summary.projectsReady && epicLists.every((q) => q.isSuccess) ? epicLists.flatMap((q) => q.data ?? []) : undefined;
  const sprints =
    summary.projectsReady && sprintLists.every((q) => q.isSuccess)
      ? sprintLists.flatMap((q) => q.data ?? [])
      : undefined;
  const active = sprints?.filter((s) => s.state === 'active');
  const sprintsFailed = sprintLists.some((query) => query.isError);
  const activeSprintBoards = useQueries({
    queries: (active ?? []).map((sprint) => ({
      ...sprintBoardQuery(sprint.projectId, sprint.id),
      refetchInterval: statusRefetchInterval,
      refetchIntervalInBackground: false,
    })),
  });
  const testCases =
    summary.projectsReady && testCaseLists.every((query) => query.isSuccess)
      ? testCaseLists.flatMap((query) => query.data ?? [])
      : undefined;
  const testCasesFailed = testCaseLists.some((query) => query.isError);
  const testCaseCounts = {
    passed: testCases?.filter((testCase) => testCase.status === 'passed').length ?? 0,
    failed: testCases?.filter((testCase) => testCase.status === 'failed').length ?? 0,
  };
  const recent = summary.items
    ?.slice()
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 5);
  const destination = (section: 'epics' | 'requirements' | 'sprints' | 'test-cases') =>
    projectId ? projectPath(projectId, section) : '/?section=' + section;
  const cards = [
    { label: 'Epics', to: destination('epics'), count: epics?.length, note: 'Active epics' },
    {
      label: 'Requirements',
      to: destination('requirements'),
      count: summary.items?.length,
      note: 'Active requirements',
    },
    { label: 'Sprints', to: destination('sprints'), count: sprints?.length, note: `${active?.length ?? 0} active` },
    {
      label: 'Test cases',
      to: destination('test-cases'),
      count: testCases?.length,
      note: testCases ? `${testCaseCounts.passed} passed · ${testCaseCounts.failed} failed` : 'Test library',
    },
  ];

  return (
    <main className="min-w-0 flex-1 bg-transparent">
      <div className="mx-auto max-w-6xl px-5 py-8 lg:px-8">
        <PageHeader
          title="Ripple Platform overview"
          subtitle={
            projectId
              ? project.data
                ? `${project.data.key} · ${project.data.name} — Planning and quality for this project.`
                : 'Planning and quality for this project.'
              : 'Planning and quality across active projects.'
          }
          action={
            <div className="flex flex-wrap gap-2">
              {(['epics', 'requirements'] as const).map((section) => (
                <Button
                  key={section}
                  size="sm"
                  variant={section === 'epics' ? 'secondary' : 'primary'}
                  onClick={() => navigate(destination(section) + (projectId ? '?create=1' : '&create=1'))}
                >
                  {section === 'epics' ? '+ Create epic' : '+ Create requirement'}
                </Button>
              ))}
            </div>
          }
        />
        {projectId && project.isError && <ErrorMessage error={project.error} />}

        <div className="mt-7 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {cards.map((card) => (
            <Card key={card.label} className="group p-4 hover:border-blue-300 sm:p-5">
              <Link to={card.to} className="block text-left">
                <p className="flex items-center justify-between text-sm font-medium text-slate-600 dark:text-slate-400">
                  {card.label}
                  <span
                    className="text-slate-400 group-hover:text-blue-700 dark:group-hover:text-blue-300"
                    aria-hidden="true"
                  >
                    ↗
                  </span>
                </p>
                <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-slate-100">{card.count ?? '—'}</p>
                <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
                  {card.count === undefined ? 'No data loaded' : card.note}
                </p>
              </Link>
            </Card>
          ))}
        </div>

        <div className="grid gap-x-5 lg:grid-cols-[1.2fr_1fr]">
          <RequirementStatusCard key={projectId ?? 'workspace'} projectId={projectId} summary={summary} />
          <Card className="mt-5 min-w-0 p-5">
            <h2 className="font-semibold text-slate-900 dark:text-slate-100">Recently updated</h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Latest requirement changes</p>
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {recent?.map((row) => (
                <Link
                  key={row.id}
                  className="flex items-center justify-between gap-3 py-3 text-sm hover:text-blue-700 dark:text-slate-200 dark:hover:text-blue-300"
                  to={projectPath(row.projectId, 'requirements') + '/' + row.id}
                >
                  <span className="min-w-0 truncate">
                    <span className="mr-2 text-xs font-medium text-blue-700">{row.key}</span>
                    {row.title}
                  </span>
                  <time className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
                    {formatDateTime(row.updatedAt)}
                  </time>
                </Link>
              ))}
              <p className="py-5 text-sm text-slate-500 dark:text-slate-400">
                {summary.failed
                  ? 'Requirements unavailable'
                  : !recent
                    ? 'Loading changes…'
                    : !recent.length
                      ? 'No active requirements yet. Create one to see it here.'
                      : null}
              </p>
            </div>
          </Card>
        </div>

        <div className="mt-5 grid items-stretch gap-5 md:grid-cols-2 xl:grid-cols-3">
          <Card className="h-full">
            <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h2 className="font-semibold text-slate-900 dark:text-slate-100">Traceability</h2>
            </div>
            <div className="p-5">
              <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                Epic → requirement → test case → step → result.
              </p>
              <Button variant="ghost" size="sm" className="mt-4" onClick={() => navigate(destination('requirements'))}>
                {projectId ? 'Open requirement' : 'Browse requirements'}
              </Button>
            </div>
          </Card>

          <TestCaseStatusCard items={testCases} loading={!testCases && !testCasesFailed} error={testCasesFailed} />

          <Card className="h-full">
            <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h2 className="font-semibold text-slate-900 dark:text-slate-100">Live status</h2>
            </div>
            <div className="p-5">
              <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                Requirement status is derived from linked test results.
              </p>
              {!sprints &&
                (sprintsFailed ? (
                  <p role="alert" className="mt-3 text-sm text-red-700 dark:text-red-300">
                    Could not load sprint status. Retrying…
                  </p>
                ) : (
                  <p role="status" className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                    Loading active sprint status…
                  </p>
                ))}
              {sprints && active?.length === 0 && (
                <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">No active sprint.</p>
              )}
              {active?.map((sprint, index) => {
                const board = activeSprintBoards[index];
                return (
                  <div
                    key={sprint.id}
                    className="mt-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-100"
                  >
                    <Link
                      to={projectPath(sprint.projectId, 'sprints') + '/' + sprint.id}
                      className="font-semibold hover:underline"
                    >
                      Active · {sprint.name}
                    </Link>
                    <p className="mt-1 text-xs text-emerald-800 dark:text-emerald-200">Ends {sprint.endDate}</p>
                    {board?.isError ? (
                      <p role="alert" className="mt-2 text-xs text-red-700 dark:text-red-300">
                        Sprint progress unavailable.
                      </p>
                    ) : board?.data ? (
                      <>
                        <div className="mt-3 flex items-center justify-between gap-3 text-xs">
                          <span>
                            {board.data.progress.verifiedPercent}% verified · {board.data.progress.total} requirements
                          </span>
                          <span>{healthLabels[board.data.progress.health]}</span>
                        </div>
                        <div
                          className="mt-2 h-2 overflow-hidden rounded-full bg-white/80 dark:bg-slate-900"
                          role="progressbar"
                          aria-label={`${sprint.name} verified requirements`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={board.data.progress.verifiedPercent}
                        >
                          <div
                            className="h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
                            style={{ width: `${board.data.progress.verifiedPercent}%` }}
                          />
                        </div>
                      </>
                    ) : (
                      <p role="status" className="mt-2 text-xs text-emerald-800 dark:text-emerald-200">
                        Loading sprint progress…
                      </p>
                    )}
                  </div>
                );
              })}
              <Button variant="ghost" size="sm" className="mt-4" onClick={() => navigate(destination('sprints'))}>
                {projectId ? 'Open sprint board' : 'Browse sprints'}
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </main>
  );
}
