import type { Project } from '@ripple/shared';
import { Button } from '../../components/ui/Button';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { useArchiveProject, useUnarchiveProject } from './queries';

export function ProjectArchiveAction({ project, disabled = false }: { project: Project; disabled?: boolean }) {
  const archive = useArchiveProject(project.id);
  const restore = useUnarchiveProject(project.id);
  const archived = Boolean(project.archivedAt);
  const action = archived ? restore : archive;
  const pending = archive.isPending || restore.isPending;
  const toggle = () => {
    const message = archived
      ? `Restore “${project.name}” to active projects?`
      : `Archive “${project.name}”? The project will become read-only. You can restore it from All projects by selecting “Include archived projects”.`;
    if (window.confirm(message)) action.mutate();
  };
  return (
    <div>
      <Button variant="secondary" size="sm" disabled={disabled || pending} onClick={toggle}>
        {archived ? 'Restore' : 'Archive'}
      </Button>
      {action.error && <ErrorMessage error={action.error} />}
    </div>
  );
}
