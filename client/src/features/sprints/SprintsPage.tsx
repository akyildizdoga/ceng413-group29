import { useParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageShell } from '../../components/ui/PageShell';

export function SprintsPage() {
  const { projectId } = useParams();
  return (
    <PageShell
      title="Sprints"
      subtitle={`Sprint management for project ${projectId ?? ''}.`}
      action={<Button disabled>+ Create sprint</Button>}
    >
      <EmptyState title="No sprints loaded" description="Sprint data will be provided by Stream A." />
    </PageShell>
  );
}
