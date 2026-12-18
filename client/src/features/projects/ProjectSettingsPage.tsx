import { useParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { PageShell } from '../../components/ui/PageShell';
import { Panel } from '../../components/ui/Panel';

export function ProjectSettingsPage() {
  const { projectId } = useParams();
  return (
    <PageShell
      title="Project settings"
      subtitle="Edit project details and archive status."
      action={
        <div className="flex gap-2">
          <Button variant="secondary" disabled>
            Edit
          </Button>
          <Button variant="danger" disabled>
            Archive
          </Button>
        </div>
      }
    >
      <Panel title="Project details">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-400">Project id</dt>
            <dd className="mt-1 font-semibold text-slate-900">{projectId ?? 'No project selected'}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-400">Name</dt>
            <dd className="mt-1 text-sm text-slate-500">No data loaded</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs uppercase tracking-wide text-slate-400">Description</dt>
            <dd className="mt-1 text-sm text-slate-500">No data loaded</dd>
          </div>
        </dl>
      </Panel>
    </PageShell>
  );
}
