import { useState } from 'react';
import { useQueries, type Query } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import type { Project, RequirementWithStatus, TestCaseWithStatus, TestRun, TestRunDetail } from '@ripple/shared';
import { statusRefetchInterval } from '../../api/useStatusQuery';
import { projectPath } from '../../app/projectSections';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../components/ui/formatDateTime';
import { epicsQuery } from '../epics/queries';
import { useProject, useProjects } from '../projects/queries';
import { RequirementFilters, filterLinks, type LibraryFilters } from '../requirements/RequirementFilters';
import { requirementsQuery } from '../requirements/queries';
import { OutcomeBadge } from '../runs/OutcomeBadge';
import { runQuery, testCaseRunsQuery } from '../runs/queries';
import { sprintRequirementsQuery, sprintsQuery } from '../sprints/queries';
import { requirementTestsQuery, testStepsQuery } from '../test-cases/queries';

const initialFilters: LibraryFilters = { includeArchived: false };

/** A workspace matrix spanning active projects, or a project-only matrix on project routes. */
export function TraceabilityPage() {
  const { projectId: routeProjectId } = useParams();
  const [filters, setFilters] = useState(initialFilters);
  const projectsQuery = useProjects(false);
  const routeProject = useProject(routeProjectId ?? '');
  const projects = routeProjectId ? (routeProject.data ? [routeProject.data] : []) : (projectsQuery.data ?? []);
  const projectIds = routeProjectId ? [routeProjectId] : projects.map((project) => project.id);
  const { linked, ...queryFilters } = filters;
  const requirementQueries = useQueries({
    queries: projectIds.map((id) => ({
      ...requirementsQuery(id, queryFilters),
      refetchInterval: statusRefetchInterval,
      refetchIntervalInBackground: false,
    })),
  });
  const epicQueries = useQueries({ queries: projectIds.map((id) => epicsQuery(id, filters.includeArchived ?? false)) });
  const sprintQueries = useQueries({ queries: projectIds.map((id) => sprintsQuery(id)) });
  const allRequirements = requirementQueries.flatMap((query) => query.data ?? []);
  const allEpics = epicQueries.flatMap((query) => query.data ?? []);
  const allSprints = sprintQueries.flatMap((query) => query.data ?? []);
  const rows = filterLinks(allRequirements, linked);
  const memberships = useQueries({
    queries: allRequirements.length
      ? allSprints.map((sprint) => sprintRequirementsQuery(sprint.projectId, sprint.id))
      : [],
  });
  const linkedTests = useQueries({
    queries: allRequirements.map((requirement) => ({
      ...requirementTestsQuery(requirement.projectId, requirement.id),
      refetchInterval: statusRefetchInterval,
      refetchIntervalInBackground: false,
    })),
  });
  const visibleTests = [
    ...new Map(
      allRequirements.flatMap((requirement, index) =>
        (linkedTests[index]?.data ?? [])
          .filter((testCase) => !testCase.archivedAt)
          .map((testCase) => [
            `${requirement.projectId}:${testCase.id}`,
            { projectId: requirement.projectId, testCase },
          ]),
      ),
    ).values(),
  ];
  const testRuns = useQueries({
    queries: visibleTests.map(({ projectId, testCase }) => ({
      ...testCaseRunsQuery(projectId, testCase.id),
      refetchInterval: statusRefetchInterval,
      refetchIntervalInBackground: false,
    })),
  });
  const projectsById = new Map(projects.map((project) => [project.id, project]));
  if (routeProject.data) projectsById.set(routeProject.data.id, routeProject.data);
  const epicNames = new Map(allEpics.map((epic) => [epic.id, epic.title]));
  const sprintNamesByRequirement = new Map<string, string[]>();
  const membershipLoadingProjects = new Set<string>();
  const membershipErrorProjects = new Set<string>();
  memberships.forEach((query, index) => {
    const projectId = allSprints[index]!.projectId;
    if (query.isPending) membershipLoadingProjects.add(projectId);
    if (query.isError) membershipErrorProjects.add(projectId);
    query.data?.forEach((requirement) => {
      const names = sprintNamesByRequirement.get(requirement.id) ?? [];
      names.push(allSprints[index]!.name);
      sprintNamesByRequirement.set(requirement.id, names);
    });
  });
  const testRunsById = new Map(visibleTests.map(({ testCase }, index) => [testCase.id, testRuns[index]]));
  const testsByRequirementId = new Map<string, TestCaseWithStatus[]>();
  allRequirements.forEach((requirement, index) =>
    testsByRequirementId.set(
      requirement.id,
      (linkedTests[index]?.data ?? []).filter((testCase) => !testCase.archivedAt),
    ),
  );
  const requirementsLoading =
    (!routeProjectId && projectsQuery.isPending) ||
    (routeProjectId ? routeProject.isPending : false) ||
    requirementQueries.some((query) => query.isPending) ||
    epicQueries.some((query) => query.isPending) ||
    sprintQueries.some((query) => query.isPending);
  const error =
    (routeProjectId ? routeProject.error : projectsQuery.error) ??
    requirementQueries.find((query) => query.error)?.error ??
    epicQueries.find((query) => query.error)?.error ??
    sprintQueries.find((query) => query.error)?.error;
  const projectOptions = projects as Project[];
  const tableRows = rows.flatMap((requirement) => {
    const requirementTests = testsByRequirementId.get(requirement.id) ?? [];
    const entries = requirementTests.length ? requirementTests : [null];
    return entries.map((testCase) => ({
      requirement,
      project: projectsById.get(requirement.projectId),
      epicName: epicNames.get(requirement.epicId) ?? '—',
      sprintNames: sprintNamesByRequirement.get(requirement.id) ?? [],
      sprintMembershipLoading: membershipLoadingProjects.has(requirement.projectId),
      sprintMembershipError: membershipErrorProjects.has(requirement.projectId),
      testCase,
      testsLoading: linkedTests[allRequirements.findIndex((item) => item.id === requirement.id)]?.isPending ?? false,
      testsError: linkedTests[allRequirements.findIndex((item) => item.id === requirement.id)]?.error,
      latestRun: testCase ? testRunsById.get(testCase.id)?.data?.find((run) => run.state !== 'aborted') : undefined,
      runLoading: testCase ? (testRunsById.get(testCase.id)?.isPending ?? false) : false,
      runError: testCase ? testRunsById.get(testCase.id)?.error : undefined,
    }));
  });

  return (
    <PageShell
      title="Traceability Matrix"
      subtitle={
        routeProjectId && routeProject.data
          ? `${routeProject.data.key} · ${routeProject.data.name} — follow requirements through linked tests and results.`
          : 'Trace requirements from epics through sprints, test cases and their latest results.'
      }
    >
      {requirementsLoading ? (
        <LoadingState label="Loading traceability matrix…" />
      ) : error ? (
        <ErrorMessage error={error} fallback="The traceability matrix could not be loaded." />
      ) : projectOptions.length === 0 ? (
        <EmptyState title="No active projects" description="Create a project to start tracking traceability." />
      ) : (
        <>
          <RequirementFilters filters={filters} change={setFilters} epics={allEpics} sprints={allSprints} />
          <Card className="overflow-hidden">
            <div className="border-b border-slate-200 px-5 py-3 dark:border-slate-800">
              <h2 className="font-semibold text-slate-900 dark:text-slate-100">Traceability Matrix</h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {rows.length} {rows.length === 1 ? 'requirement' : 'requirements'} · current derived test status and
                historical latest run outcome are shown separately
              </p>
            </div>
            {allRequirements.length === 0 ? (
              <EmptyState
                title="No requirements yet"
                description="Create a requirement under an epic to begin traceability."
              />
            ) : tableRows.length === 0 ? (
              <EmptyState title="No matching requirements" description="Try changing the search or filters." />
            ) : (
              <TraceabilityTable rows={tableRows} />
            )}
          </Card>
        </>
      )}
    </PageShell>
  );
}

interface MatrixRow {
  requirement: RequirementWithStatus;
  project: Project | undefined;
  epicName: string;
  sprintNames: string[];
  sprintMembershipLoading: boolean;
  sprintMembershipError: boolean;
  testCase: TestCaseWithStatus | null;
  testsLoading: boolean;
  testsError: Error | null | undefined;
  latestRun: TestRun | undefined;
  runLoading: boolean;
  runError: Error | null | undefined;
}

function TraceabilityTable({ rows }: { rows: MatrixRow[] }) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="overflow-x-auto">
      <table
        aria-label="Project traceability matrix"
        className="w-full min-w-[980px] border-collapse text-left text-sm"
      >
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950 dark:text-slate-400">
          <tr>
            <th scope="col" className="px-3 py-3">
              Project
            </th>
            <th scope="col" className="px-3 py-3">
              Epic
            </th>
            <th scope="col" className="px-3 py-3">
              Sprint
            </th>
            <th scope="col" className="px-3 py-3">
              Requirement
            </th>
            <th scope="col" className="px-3 py-3">
              Test case
            </th>
            <th scope="col" className="px-3 py-3">
              Derived test status
            </th>
            <th scope="col" className="px-3 py-3">
              Latest run outcome
            </th>
            <th scope="col" className="px-3 py-3">
              Requirement status
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
          {rows.map((row) => {
            const rowKey = `${row.requirement.id}:${row.testCase?.id ?? 'without-test'}`;
            const isExpanded = expanded.has(rowKey);
            return <TraceabilityRow key={rowKey} row={row} expanded={isExpanded} toggle={() => toggle(rowKey)} />;
          })}
        </tbody>
      </table>
    </div>
  );
}

function TraceabilityRow({ row, expanded, toggle }: { row: MatrixRow; expanded: boolean; toggle: () => void }) {
  const {
    requirement,
    project,
    epicName,
    sprintNames,
    sprintMembershipLoading,
    sprintMembershipError,
    testCase,
    testsLoading,
    testsError,
    latestRun,
    runLoading,
    runError,
  } = row;
  return (
    <>
      <tr className="align-top hover:bg-blue-50/60 dark:hover:bg-slate-800/50">
        <td className="px-3 py-4">
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            {project?.key ?? requirement.projectId}
          </div>
          <div className="mt-1 max-w-36 text-xs text-slate-500 dark:text-slate-400">{project?.name ?? ''}</div>
        </td>
        <td className="px-3 py-4 text-slate-700 dark:text-slate-300">{epicName}</td>
        <td className="px-3 py-4 text-slate-700 dark:text-slate-300">
          {sprintMembershipLoading ? (
            <span role="status">Loading sprint membership…</span>
          ) : sprintMembershipError ? (
            <span role="alert" className="text-red-700 dark:text-red-300">
              Sprint membership unavailable
            </span>
          ) : (
            sprintNames.join(', ') || '—'
          )}
        </td>
        <td className="px-3 py-4">
          <Link
            className="font-semibold text-blue-700 hover:underline dark:text-blue-300"
            to={`${projectPath(requirement.projectId, 'requirements')}/${requirement.id}`}
          >
            {requirement.key}
          </Link>
          <div className="mt-1 text-slate-600 dark:text-slate-300">{requirement.title}</div>
        </td>
        <td className="px-3 py-4">
          {testsLoading ? (
            <span className="text-slate-500">Loading…</span>
          ) : testsError ? (
            <span className="text-red-700">Unavailable</span>
          ) : testCase ? (
            <div className="flex items-start gap-2">
              <div>
                <Link
                  className="font-semibold text-blue-700 hover:underline dark:text-blue-300"
                  to={`${projectPath(requirement.projectId, 'test-cases')}/${testCase.id}`}
                >
                  {testCase.key}
                </Link>
                <div className="mt-1 max-w-56 text-slate-600 dark:text-slate-300">{testCase.title}</div>
              </div>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`${expanded ? 'Collapse' : 'Expand'} ${testCase.key} details`}
                aria-expanded={expanded}
                onClick={toggle}
              >
                {expanded ? '−' : '+'}
              </Button>
            </div>
          ) : (
            <span className="text-slate-500 dark:text-slate-400">—</span>
          )}
        </td>
        <td className="px-3 py-4">
          {testsLoading ? (
            <span role="status">Loading test status…</span>
          ) : testsError ? (
            <span role="alert" className="text-red-700 dark:text-red-300">
              Test status unavailable
            </span>
          ) : testCase ? (
            <StatusBadge status={testCase.status} />
          ) : (
            '—'
          )}
        </td>
        <td className="px-3 py-4">
          {testsLoading ? (
            <span role="status">Loading linked tests…</span>
          ) : testsError ? (
            <span role="alert" className="text-red-700 dark:text-red-300">
              Run outcome unavailable
            </span>
          ) : !testCase ? (
            '—'
          ) : runLoading ? (
            <span role="status">Loading run history…</span>
          ) : runError ? (
            <span role="alert" className="text-red-700 dark:text-red-300">
              Run history unavailable
            </span>
          ) : latestRun ? (
            <div className="space-y-1">
              <OutcomeBadge outcome={latestRun.outcome} />
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {formatDateTime(latestRun.finishedAt ?? latestRun.startedAt)}
              </div>
            </div>
          ) : (
            <span className="text-slate-500 dark:text-slate-400">No non-aborted run</span>
          )}
        </td>
        <td className="px-3 py-4">
          <StatusBadge status={requirement.status} />
        </td>
      </tr>
      {expanded && testCase && (
        <tr className="bg-slate-50/80 dark:bg-slate-950/50">
          <td colSpan={8} className="p-4 sm:p-5">
            <RequirementTestDetails projectId={requirement.projectId} tests={[testCase]} />
          </td>
        </tr>
      )}
    </>
  );
}

function RequirementTestDetails({ projectId, tests }: { projectId: string; tests: TestCaseWithStatus[] }) {
  const stepQueries = useQueries({ queries: tests.map((testCase) => testStepsQuery(projectId, testCase.id)) });
  const runQueries = useQueries({
    queries: tests.map((testCase) => ({
      ...testCaseRunsQuery(projectId, testCase.id),
      refetchInterval: statusRefetchInterval,
      refetchIntervalInBackground: false,
    })),
  });
  const latestRuns = runQueries.map((query) => query.data?.find((run) => run.state !== 'aborted'));
  const runDetailQueries = useQueries({
    queries: latestRuns.map((run, index) => ({
      ...runQuery(projectId, run?.id ?? `no-run-${tests[index]!.id}`),
      enabled: Boolean(run),
      // Keep polling while the row is expanded so a transition to completed cannot strand stale detail data.
      refetchInterval: (query: Query<TestRunDetail, Error>) =>
        query.state.data?.state === 'in_progress' ? statusRefetchInterval() : false,
      refetchIntervalInBackground: false,
    })),
  });

  return (
    <div className="space-y-3" aria-label="Expanded traceability details">
      {tests.map((testCase, index) => {
        const stepsQuery = stepQueries[index];
        const runsQuery = runQueries[index];
        const latestRun = latestRuns[index];
        const runDetail = runDetailQueries[index];
        return (
          <section
            key={testCase.id}
            className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            aria-label={`Test case ${testCase.key}`}
          >
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`${projectPath(projectId, 'test-cases')}/${testCase.id}`}
                className="font-semibold text-blue-700 hover:underline dark:text-blue-300"
              >
                {testCase.key} · {testCase.title}
              </Link>
              <StatusBadge status={testCase.status} />
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Current test steps</h3>
                {stepsQuery?.isPending ? (
                  <LoadingState label={`Loading current steps for ${testCase.key}…`} />
                ) : stepsQuery?.error ? (
                  <ErrorMessage error={stepsQuery.error} fallback="Current test steps could not be loaded." />
                ) : stepsQuery?.data?.length ? (
                  <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-slate-700 dark:text-slate-300">
                    {stepsQuery.data.map((step) => (
                      <li key={step.id}>
                        <span className="font-medium">{step.action}</span>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Expected: {step.expectedResult}</p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-2 text-sm text-slate-500">No current steps.</p>
                )}
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Latest non-aborted run</h3>
                {runsQuery?.isPending ? (
                  <LoadingState label={`Loading latest run for ${testCase.key}…`} />
                ) : runsQuery?.error ? (
                  <ErrorMessage error={runsQuery.error} fallback="Latest test result could not be loaded." />
                ) : !latestRun ? (
                  <p className="mt-2 text-sm text-slate-500">No non-aborted run yet.</p>
                ) : runDetail?.isPending ? (
                  <LoadingState label="Loading recorded step results…" />
                ) : runDetail?.error ? (
                  <ErrorMessage error={runDetail.error} fallback="Recorded step results could not be loaded." />
                ) : runDetail?.data ? (
                  <div className="mt-2 space-y-2 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <OutcomeBadge outcome={runDetail.data.outcome} />
                      <span className="text-slate-600 dark:text-slate-300">by {latestRun.executedBy}</span>
                      <Link
                        to={`/projects/${projectId}/runs/${latestRun.id}`}
                        className="font-medium text-blue-700 hover:underline dark:text-blue-300"
                      >
                        Open run
                      </Link>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Recorded step snapshots from when this run started; these are separate from current test
                      definitions.
                    </p>
                    <ol className="list-decimal space-y-2 pl-5 text-slate-700 dark:text-slate-300">
                      {runDetail.data.steps.map((step) => (
                        <li key={step.id}>
                          <span className="font-medium">{step.actionSnapshot}</span>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Expected: {step.expectedSnapshot}
                          </p>
                          <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                            Result: {step.outcome ? <OutcomeBadge outcome={step.outcome} /> : <span>Not recorded</span>}
                            {step.actualResult && <span>{step.actualResult}</span>}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </div>
                ) : null}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
