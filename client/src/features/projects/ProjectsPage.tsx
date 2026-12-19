import { useState, type FormEvent } from 'react';
import { projectPath, useSelectedSection } from '../../app/projectSections';
import { Link, useNavigate } from 'react-router';
import type { Project } from '@ripple/shared';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { formatDateTime } from '../../components/ui/formatDateTime';
import { ProjectArchiveAction } from './ProjectArchiveAction';
import { projectInputSchemas, useCreateProject, useProjects } from './queries';

export function ProjectsPage() {
  const section = useSelectedSection();
  const navigate = useNavigate();
  const [includeArchived, setIncludeArchived] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ key: '', name: '', description: '' });
  const [formError, setFormError] = useState('');
  const projectsQuery = useProjects(includeArchived);
  const createProject = useCreateProject();

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = projectInputSchemas.create.safeParse(form);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid project');
      return;
    }
    setFormError('');
    createProject.mutate(parsed.data, {
      onSuccess: (project) => {
        void navigate(projectPath(project.id, section?.id));
        setShowCreate(false);
        setForm({ key: '', name: '', description: '' });
      },
    });
  };

  const projectCard = (project: Project) => (
    <Card key={project.id} className="p-5">
      <div className="flex items-start gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-blue-50 text-sm font-bold text-blue-700">
          {project.key.slice(0, 2)}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">
              <Link className="hover:text-blue-700" to={projectPath(project.id, section?.id)}>
                {project.name}
              </Link>
            </h2>
            {project.archivedAt && (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">Archived</span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">{project.key}</p>
        </div>
      </div>
      <p className="mt-4 text-sm text-slate-600">{project.description || 'No description.'}</p>
      <p className="mt-2 text-xs text-slate-400">Updated {formatDateTime(project.updatedAt)}</p>
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <Link
          to={projectPath(project.id, section?.id)}
          className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Open {section?.label ?? 'project'} →
        </Link>
        {section?.id !== 'settings' && (
          <Link
            to={projectPath(project.id, 'settings')}
            className="text-sm font-medium text-slate-600 hover:text-blue-700"
          >
            Project settings
          </Link>
        )}
        <ProjectArchiveAction project={project} />
      </div>
    </Card>
  );

  return (
    <PageShell
      title={section?.label ?? 'Projects'}
      subtitle={
        section ? `Choose a project to open ${section.label}.` : 'Create and manage the projects in your workspace.'
      }
      action={
        <Button onClick={() => setShowCreate((visible) => !visible)}>
          {showCreate ? 'Cancel' : '+ Create project'}
        </Button>
      }
    >
      {showCreate && (
        <form
          onSubmit={submit}
          className="mb-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Project key
              <input
                value={form.key}
                onChange={(event) => setForm((current) => ({ ...current, key: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                required
              />
            </label>
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              Name
              <input
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                required
              />
            </label>
            <label className="text-sm font-semibold text-slate-700 md:col-span-2 dark:text-slate-200">
              Description
              <textarea
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                rows={3}
              />
            </label>
          </div>
          {formError && <ErrorMessage error={formError} />}
          {createProject.error && <ErrorMessage error={createProject.error} />}
          <Button type="submit" className="mt-4" disabled={createProject.isPending}>
            {createProject.isPending ? 'Creating…' : 'Create project'}
          </Button>
        </form>
      )}

      <label className="mb-5 flex items-center gap-2 text-sm text-slate-600">
        <input
          type="checkbox"
          checked={includeArchived}
          onChange={(event) => setIncludeArchived(event.target.checked)}
        />
        Include archived projects
      </label>

      {projectsQuery.isLoading && <LoadingState label="Loading projects…" />}
      {projectsQuery.isError && <ErrorMessage error={projectsQuery.error} />}
      {projectsQuery.data && projectsQuery.data.length === 0 && (
        <EmptyState title="No projects loaded" description="Create a project to begin." />
      )}
      {projectsQuery.data && projectsQuery.data.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">{projectsQuery.data.map(projectCard)}</div>
      )}
    </PageShell>
  );
}
