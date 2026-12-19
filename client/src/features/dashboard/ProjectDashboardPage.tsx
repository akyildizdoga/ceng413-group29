import { Link, useNavigate, useParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/PageHeader';

export function ProjectDashboardPage() {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const project = projectId ?? '';
  const cards = [
    { label: 'Epics', to: `/projects/${project}/epics` },
    { label: 'Requirements', to: `/projects/${project}/requirements` },
    { label: 'Sprints', to: `/projects/${project}/sprints` },
    { label: 'Test cases', to: `/projects/${project}/test-cases` },
  ];

  return (
    <main className="min-w-0 flex-1 bg-slate-50 dark:bg-slate-950">
      <div className="mx-auto max-w-[920px] px-5 py-8">
        <PageHeader title="Ripple Platform overview" subtitle="A quick view of project planning and quality." />

        <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => (
            <Card key={card.label} className="p-5 hover:border-blue-300">
              <Link to={card.to} className="block text-left">
                <p className="text-sm text-slate-500 dark:text-slate-400">{card.label}</p>
                <p className="mt-2 text-3xl font-bold text-slate-900 dark:text-slate-100">—</p>
                <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">No data loaded</p>
              </Link>
            </Card>
          ))}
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
              <Button
                variant="ghost"
                size="sm"
                className="mt-4"
                onClick={() => navigate(`/projects/${project}/requirements`)}
              >
                Open requirement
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
              <Button
                variant="ghost"
                size="sm"
                className="mt-4"
                onClick={() => navigate(`/projects/${project}/sprints`)}
              >
                Open sprint board
              </Button>
            </div>
          </Card>
        </div>
      </div>
    </main>
  );
}
