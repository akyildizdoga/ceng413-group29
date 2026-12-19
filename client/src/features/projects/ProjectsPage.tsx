import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { Project } from '@ripple/shared';
import { EmptyState } from '../../components/ui/EmptyState';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { formatDateTime } from '../../components/ui/formatDateTime';
import { projectInputSchemas, useCreateProject, useProjects } from './queries';

export function ProjectsPage() {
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
      onSuccess: () => {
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
            <h2 className="text-lg font-semibold text-slate-900">{project.name}</h2>
            {project.archivedAt && (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">Archived</span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">{project.key}</p>
        </div>
      </div>
      <p className="mt-4 text-sm text-slate-600">{project.description || 'No description.'}</p>
      <p className="mt-2 text-xs text-slate-400">Updated {formatDateTime(project.updatedAt)}</p>
      <Link
        to={`/projects/${project.id}/settings`}
        className="mt-5 inline-block rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700"
      >
        Project settings
      </Link>
    </Card>
  );

  return (
    <PageShell
      title="Projects"
      subtitle="Create and manage the projects in your workspace."
      action={
        <Button onClick={() => setShowCreate((visible) => !visible)}>
          {showCreate ? 'Cancel' : '+ Create project'}
        </Button>
      }
    >
      {showCreate && (
        <form onSubmit={submit} className="mb-5 rounded-xl border border-slate-200 bg-white p-5">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">
              Project key
              <input
                value={form.key}
                onChange={(event) => setForm((current) => ({ ...current, key: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Name
              <input
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
            </label>
            <label className="text-sm font-semibold text-slate-700 md:col-span-2">
              Description
              <textarea
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
