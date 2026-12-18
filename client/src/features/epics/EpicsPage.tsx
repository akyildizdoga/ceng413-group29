import { useParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageShell } from '../../components/ui/PageShell';

export function EpicsPage() {
  const { projectId } = useParams();
  return (
    <PageShell
      title="Epics"
      subtitle={`Epic management for project ${projectId ?? ''}.`}
      action={<Button disabled>+ Create epic</Button>}
    >
      <EmptyState title="No epics loaded" description="Epic data will be provided by Stream B." />
    </PageShell>
  );
}
