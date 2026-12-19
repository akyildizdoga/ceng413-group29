import { useParams } from 'react-router';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageShell } from '../../components/ui/PageShell';
import { RunHistoryPanel } from '../runs/RunHistoryPanel';

export function SprintBoardPage() {
  const { projectId, sprintId } = useParams();
  const project = projectId ?? '';
  const sprint = sprintId ?? '';

  return (
    <PageShell title="Sprint board" subtitle={`Sprint ${sprint} for project ${project}.`}>
      <div className="grid gap-4 lg:grid-cols-3">
        {['Planned', 'In progress', 'Completed'].map((column) => (
          <section key={column} className="rounded-xl border border-slate-200 bg-slate-100 p-4">
            <h2 className="text-sm font-semibold text-slate-700">{column}</h2>
            <div className="mt-3">
              <EmptyState title="No items" description="Sprint items will be provided by Stream A." />
            </div>
          </section>
        ))}
      </div>
      <div className="mt-5">
        <RunHistoryPanel projectId={project} sprintId={sprint} />
      </div>
    </PageShell>
  );
}
