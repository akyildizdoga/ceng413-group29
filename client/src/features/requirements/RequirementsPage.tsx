import { useParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageShell } from '../../components/ui/PageShell';

export function RequirementsPage() {
  const { projectId } = useParams();
  return (
    <PageShell
      title="Requirements"
      subtitle={`Requirement management for project ${projectId ?? ''}.`}
      action={<Button disabled>+ Create requirement</Button>}
    >
      <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-[1fr_180px_auto]">
        <input
          disabled
          aria-label="Search requirements"
          placeholder="Search key, title or description"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
        />
        <select
          disabled
          aria-label="Filter status"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
        >
          <option>All statuses</option>
        </select>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" disabled />
          Include archived
        </label>
      </div>
      <EmptyState title="No requirements loaded" description="Requirement data will be provided by Stream B." />
    </PageShell>
  );
}
