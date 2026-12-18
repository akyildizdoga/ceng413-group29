import { useParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageShell } from '../../components/ui/PageShell';
import { Panel } from '../../components/ui/Panel';
import { RunHistoryPanel } from '../runs/RunHistoryPanel';
import { RequirementTestsPanel } from '../test-cases/RequirementTestsPanel';

export function RequirementDetailPage() {
  const { projectId, requirementId } = useParams();
  const project = projectId ?? '';
  const requirement = requirementId ?? '';

  return (
    <PageShell
      title="Requirement detail"
      subtitle={`Requirement ${requirement} for project ${project}.`}
      action={
        <div className="flex gap-2">
          <Button variant="secondary" disabled>
            Edit
          </Button>
          <Button variant="secondary" disabled>
            Archive
          </Button>
        </div>
      }
    >
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <p className="text-sm font-medium text-slate-500">{requirement}</p>
        <h2 className="mt-2 text-xl font-semibold text-slate-900">No requirement data loaded</h2>
        <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-5">
          <h3 className="text-sm font-semibold text-slate-900">Description</h3>
          <p className="mt-2 text-sm text-slate-500">Requirement data will be provided by Stream B.</p>
        </div>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Panel title="Acceptance criteria">
            <EmptyState title="No criteria loaded" description="Acceptance criteria will be provided by Stream B." />
          </Panel>
          <RequirementTestsPanel projectId={project} requirementId={requirement} />
        </div>
        <div className="space-y-5">
          <RunHistoryPanel projectId={project} requirementId={requirement} />
          <Panel title="Traceability">
            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Project</dt>
                <dd className="font-medium text-slate-900">{project}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-slate-500">Requirement</dt>
                <dd className="font-medium text-slate-900">{requirement}</dd>
              </div>
            </dl>
          </Panel>
        </div>
      </div>
    </PageShell>
  );
}
