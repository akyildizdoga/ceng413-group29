import { useConfirmation } from '../../components/ui/Dialog';
import type { Project } from '@ripple/shared';
import { Button } from '../../components/ui/Button';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { useArchiveProject, useUnarchiveProject } from './queries';

export function ProjectArchiveAction({ project, disabled = false }: { project: Project; disabled?: boolean }) {
  const { ask, confirmation } = useConfirmation();
  const archive = useArchiveProject(project.id);
  const restore = useUnarchiveProject(project.id);
  const archived = Boolean(project.archivedAt);
  const action = archived ? restore : archive;
  const pending = archive.isPending || restore.isPending;
  const toggle = () => {
    const message = archived
      ? `Restore “${project.name}” to active projects?`
      : `Archive “${project.name}”? The project will become read-only. You can restore it from All projects by opening the Archived tab.`;
    ask(archived ? 'Restore project' : 'Archive project', message, () => action.mutate());
  };
  return (
    <div>
      <Button variant="secondary" size="sm" disabled={disabled || pending} onClick={toggle}>
        {archived ? 'Restore' : 'Archive'}
      </Button>
      {confirmation}
      {action.error && <ErrorMessage error={action.error} />}
    </div>
  );
}
