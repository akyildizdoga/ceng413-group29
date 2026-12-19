import { useQueries } from '@tanstack/react-query';
import { epicsQuery } from '../epics/queries';
import { sprintsQuery } from '../requirements/queries';
import { formatDateTime } from '../../components/ui/formatDateTime';
import { Link, useNavigate, useParams } from 'react-router';
import { projectPath } from '../../app/projectSections';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/PageHeader';

import { RequirementStatusCard, useDashboardRequirements } from './RequirementStatusCard';

export function ProjectDashboardPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const summary = useDashboardRequirements(projectId);
  const epicLists = useQueries({ queries: summary.ids.map((id) => epicsQuery(id, false)) });
  const sprintLists = useQueries({ queries: summary.ids.map((id) => sprintsQuery(id)) });
  const epics =
    summary.projectsReady && epicLists.every((q) => q.isSuccess) ? epicLists.flatMap((q) => q.data ?? []) : undefined;
  const sprints =
    summary.projectsReady && sprintLists.every((q) => q.isSuccess)
      ? sprintLists.flatMap((q) => q.data ?? [])
      : undefined;
  const active = sprints?.filter((s) => s.state === 'active');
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
      count: summary.items ? 'Open' : undefined,
      note: 'Test library',
    },
  ];

  return (
    <main className="min-w-0 flex-1 bg-slate-50 dark:bg-slate-950">
      <div className="mx-auto max-w-6xl px-5 py-8 lg:px-8">
        <PageHeader
          title="Ripple Platform overview"
          subtitle={
            projectId ? 'Planning and quality for this project.' : 'Planning and quality across active projects.'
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

        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <Card>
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

          <Card>
            <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <h2 className="font-semibold text-slate-900 dark:text-slate-100">Live status</h2>
            </div>
            <div className="p-5">
              <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
                Requirement status is derived from linked test results.
              </p>
              {active?.map((sprint) => (
                <Link
                  key={sprint.id}
                  to={projectPath(sprint.projectId, 'sprints') + '/' + sprint.id}
                  className="mt-3 block rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                >
                  Active · {sprint.name} · {sprint.endDate}
                </Link>
              ))}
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
