import { useParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageShell } from '../../components/ui/PageShell';

export function TestCasesPage() {
  const { projectId } = useParams();
  return (
    <PageShell
      title="Test cases"
      subtitle={`Test case management for project ${projectId ?? ''}.`}
      action={<Button disabled>+ Create test case</Button>}
    >
      <EmptyState title="No test cases loaded" description="Test case data will be provided by Stream C." />
    </PageShell>
  );
}
