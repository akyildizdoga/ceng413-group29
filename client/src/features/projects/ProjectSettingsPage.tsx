import { useState, type FormEvent } from 'react';
import { useParams } from 'react-router';
import { Button } from '../../components/ui/Button';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { Panel } from '../../components/ui/Panel';
import { formatDateTime } from '../../components/ui/formatDateTime';
import { projectInputSchemas, useArchiveProject, useProject, useUnarchiveProject, useUpdateProject } from './queries';

export function ProjectSettingsPage() {
  const { projectId } = useParams();
  const id = projectId ?? '';
  const projectQuery = useProject(id);
  const updateProject = useUpdateProject(id);
  const archiveProject = useArchiveProject(id);
  const unarchiveProject = useUnarchiveProject(id);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: '', description: '' });
  const [formError, setFormError] = useState('');

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = projectInputSchemas.update.safeParse(form);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid project');
      return;
    }
    setFormError('');
    updateProject.mutate(parsed.data, { onSuccess: () => setEditing(false) });
  };

  const toggleArchive = () => {
    if (!projectQuery.data) return;
    const action = projectQuery.data.archivedAt ? unarchiveProject : archiveProject;
    const message = projectQuery.data.archivedAt
      ? 'Unarchive this project?'
      : 'Archive this project? Archived projects are read-only.';
    if (window.confirm(message)) action.mutate();
  };

  const startEditing = () => {
    if (!projectQuery.data) return;
    setForm({ name: projectQuery.data.name, description: projectQuery.data.description });
    setEditing(true);
  };

  if (!projectId) return <ErrorMessage error={new Error('Project id is missing')} />;
  if (projectQuery.isLoading) return <LoadingState label="Loading project…" />;
  if (projectQuery.isError) return <ErrorMessage error={projectQuery.error} />;
  if (!projectQuery.data) return <ErrorMessage error={new Error('Project not found')} />;

  const project = projectQuery.data;
  const archived = Boolean(project.archivedAt);

  return (
    <PageShell
      title="Project settings"
      subtitle="Edit project details and archive status."
      action={
        <div className="flex gap-2">
          <Button variant="secondary" disabled={archived || updateProject.isPending} onClick={startEditing}>
            Edit
          </Button>
          <Button
            variant={archived ? 'secondary' : 'danger'}
            disabled={archiveProject.isPending || unarchiveProject.isPending}
            onClick={toggleArchive}
          >
            {archived ? 'Unarchive' : 'Archive'}
          </Button>
        </div>
      }
    >
      <Panel title="Project details">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-400">Project id</dt>
            <dd className="mt-1 font-semibold text-slate-900">{project.id}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-400">Name</dt>
            <dd className="mt-1 font-semibold text-slate-900">{project.name}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs uppercase tracking-wide text-slate-400">Description</dt>
            <dd className="mt-1 text-sm text-slate-600">{project.description || 'No description.'}</dd>
          </div>
        </dl>
      </Panel>

      <Panel title="Project key" action={<span className="text-xs text-slate-400">Read-only</span>}>
        <p className="font-semibold text-slate-900">{project.key}</p>
      </Panel>

      <Panel title="Timestamps">
        <p className="text-sm text-slate-600">Created {formatDateTime(project.createdAt)}</p>
        <p className="mt-2 text-sm text-slate-600">Updated {formatDateTime(project.updatedAt)}</p>
      </Panel>

      {editing && (
        <form onSubmit={save} className="rounded-xl border border-slate-200 bg-white p-5">
          <label className="text-sm font-semibold text-slate-700">
            Name
            <input
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </label>
          <label className="mt-4 block text-sm font-semibold text-slate-700">
            Description
            <textarea
              value={form.description}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              rows={3}
            />
          </label>
          {formError && <ErrorMessage error={formError} />}
          {updateProject.error && <ErrorMessage error={updateProject.error} />}
          <div className="mt-4 flex gap-2">
            <Button type="submit" disabled={updateProject.isPending}>
              {updateProject.isPending ? 'Saving…' : 'Save'}
            </Button>
            <Button variant="secondary" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      )}

      {(archiveProject.error || unarchiveProject.error) && (
        <ErrorMessage error={archiveProject.error ?? unarchiveProject.error} />
      )}
    </PageShell>
  );
}
