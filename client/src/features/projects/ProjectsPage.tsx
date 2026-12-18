import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import { PageShell } from '../../components/ui/PageShell';

export function ProjectsPage() {
  return (
    <PageShell
      title="Projects"
      subtitle="Create and manage the projects in your workspace."
      action={<Button disabled>+ Create project</Button>}
    >
      <EmptyState title="No projects loaded" description="Project data will be provided by Stream B." />
    </PageShell>
  );
}
