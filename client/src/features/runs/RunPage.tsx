import { useParams } from 'react-router';
import { PageShell } from '../../components/ui/PageShell';
import { Panel } from '../../components/ui/Panel';

export function RunPage() {
  const { projectId, runId } = useParams();
  return (
    <PageShell title="Test run" subtitle={`Run ${runId ?? ''} for project ${projectId ?? ''}.`}>
      <Panel title="Execution details">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-400">Run id</dt>
            <dd className="mt-1 font-semibold text-slate-900">{runId ?? 'No run selected'}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-400">Project id</dt>
            <dd className="mt-1 font-semibold text-slate-900">{projectId ?? 'No project selected'}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs uppercase tracking-wide text-slate-400">Notes</dt>
            <dd className="mt-1 text-sm text-slate-500">No run data loaded.</dd>
          </div>
        </dl>
      </Panel>
    </PageShell>
  );
}
