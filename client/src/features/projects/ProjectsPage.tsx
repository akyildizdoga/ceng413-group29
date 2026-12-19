import { SettingsIcon } from '../../components/ui/SettingsIcon';
import { useQueries } from '@tanstack/react-query';
import { epicsQuery } from '../epics/queries';
import { RequirementFilters, filterLinks, type LibraryFilters } from '../requirements/RequirementFilters';
import { RequirementTable } from '../requirements/RequirementTable';
import { useRequirements } from '../requirements/queries';
import { useSprints } from '../sprints/queries';
import { ProjectMetrics } from './ProjectMetrics';
import { ViewSwitcher } from '../../components/ui/ViewSwitcher';
import { Dialog } from '../../components/ui/Dialog';
import { useState, type FormEvent } from 'react';
import { projectPath, useSelectedSection } from '../../app/projectSections';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { NAME_MAX, TEXT_MAX, type Project, type Epic } from '@ripple/shared';
import { EmptyState } from '../../components/ui/EmptyState';
import { CountedField } from '../../components/ui/CountedField';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { formatDateTime } from '../../components/ui/formatDateTime';
import { ProjectArchiveAction } from './ProjectArchiveAction';
import { projectInputSchemas, useCreateProject, useProjects } from './queries';

type Section = NonNullable<ReturnType<typeof useSelectedSection>>;

function ProjectRequirements({
  projectId,
  projectName,
  projectKey,
  filters,
  epics,
}: {
  projectId: string;
  projectName: string;
  projectKey: string;
  filters: LibraryFilters;
  epics: Epic[];
}) {
  const { linked, ...query } = filters;
  const requirements = useRequirements(projectId, query);
  const sprints = useSprints(projectId);
  if (requirements.isError) return <ErrorMessage error={requirements.error} />;
  if (!requirements.data) return <LoadingState label="Loading requirements…" />;
  const rows = filterLinks(requirements.data, linked);
  if (!rows.length)
    return (
      <p className="px-5 pb-4 text-sm text-slate-500 dark:text-slate-400">
        {Object.values(filters).some(Boolean) ? 'No requirements match.' : 'No active requirements.'}
      </p>
    );
  return (
    <>
      {sprints.isError && <ErrorMessage error={sprints.error} />}
      <RequirementTable
        projectId={projectId}
        projectName={projectName}
        projectKey={projectKey}
        items={rows}
        epics={epics}
        sprints={sprints.data ?? []}
      />
    </>
  );
}

function SectionProjects({ section }: { section: Section }) {
  const projects = useProjects(false);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [choosing, setChoosing] = useState(params.get('create') === '1');
  const item = section.id === 'epics' ? 'epic' : section.id === 'requirements' ? 'requirement' : null;
  const active = projects.data ?? [];
  const [filters, setFilters] = useState<LibraryFilters>({ includeArchived: false });
  const library = item === 'requirement' && !choosing;
  const epicQueries = useQueries({ queries: library ? active.map((p) => epicsQuery(p.id, false)) : [] });
  const epics = epicQueries.flatMap((q) => q.data ?? []);
  const selectedEpic = library ? epics.find((e) => e.id === filters.epicId) : undefined;
  const visible = selectedEpic ? active.filter((p) => p.id === selectedEpic.projectId) : active;
  const destination = (id: string, create: boolean) => projectPath(id, section.id) + (create ? '?create=1' : '');

  function startCreation() {
    if (choosing) {
      setChoosing(false);
      return;
    }
    if (active.length === 1) {
      void navigate(destination(active[0]!.id, true));
    } else setChoosing(!choosing);
  }

  return (
    <PageShell
      title={section.label}
      subtitle={
        choosing
          ? `Choose a project for the new ${item}.`
          : item
            ? item === 'epic'
              ? 'Choose a project to open its epics.'
              : `Active ${item}s grouped by project.`
            : `Choose a project to open ${section.label}.`
      }
      action={
        item && (
          <Button disabled={!active.length} onClick={startCreation}>
            {choosing ? 'Cancel' : `+ Create ${item}`}
          </Button>
        )
      }
    >
      {projects.isLoading && <LoadingState label="Loading projects…" />}
      {projects.isError && <ErrorMessage error={projects.error} />}
      {projects.isSuccess && !active.length && (
        <Card className="p-5">
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Create or restore a project in All projects to get started.
          </p>
          <Link className="mt-3 inline-block font-semibold text-blue-700" to="/?section=projects">
            Go to All projects →
          </Link>
        </Card>
      )}
      {library && active.length > 0 && <RequirementFilters filters={filters} change={setFilters} epics={epics} />}
      {epicQueries.map((q, i) => q.isError && <ErrorMessage key={active[i]!.id} error={q.error} />)}
      {active.length > 0 && (
        <Card className="divide-y divide-slate-100 dark:divide-slate-800">
          {visible.map((project) => (
            <div key={project.id}>
              <Link
                aria-label={project.name}
                to={destination(project.id, choosing)}
                className="flex items-center justify-between gap-4 rounded-lg p-5 hover:bg-blue-50 dark:hover:bg-slate-800"
              >
                <span className="min-w-0">
                  <span className="block text-xs font-semibold tracking-wide text-slate-500 dark:text-slate-400">
                    {project.key}
                  </span>
                  <span className="block break-words font-semibold text-slate-900 dark:text-slate-100">
                    {project.name}
                  </span>
                </span>
                <span className="shrink-0 text-sm font-medium text-blue-700" aria-hidden="true">
                  {choosing ? `Create ${item} →` : '→'}
                </span>
              </Link>
              {library && (
                <ProjectRequirements
                  projectId={project.id}
                  projectName={project.name}
                  projectKey={project.key}
                  filters={filters}
                  epics={epics}
                />
              )}
            </div>
          ))}
        </Card>
      )}
    </PageShell>
  );
}

export function ProjectsPage() {
  const section = useSelectedSection();
  return section ? <SectionProjects key={section.id} section={section} /> : <AllProjects />;
}

function AllProjects() {
  const navigate = useNavigate();
  const [scope, setScope] = useState<'Active' | 'Archived' | 'All'>('Active');
  const [compact, setCompact] = useState(false);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ key: '', name: '', description: '' });
  const [formError, setFormError] = useState('');
  const projectsQuery = useProjects(scope !== 'Active');
  const visible = (projectsQuery.data ?? []).filter(
    (p) =>
      (scope !== 'Archived' || p.archivedAt) &&
      (p.key + ' ' + p.name).toLowerCase().includes(search.trim().toLowerCase()),
  );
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
        void navigate(projectPath(project.id));
        setShowCreate(false);
        setForm({ key: '', name: '', description: '' });
      },
    });
  };

  const projectCard = (project: Project) => (
    <Card
      key={project.id}
      className={`relative p-5 hover:border-blue-300 ${compact ? 'lg:grid lg:grid-cols-[1fr_1fr_auto] md:items-center md:gap-6' : ''}`}
    >
      <div className="flex min-w-0 items-start gap-3 pr-8">
        <div
          className={`grid size-11 shrink-0 place-items-center rounded-xl text-sm font-bold ${['bg-blue-50 text-blue-700', 'bg-emerald-50 text-emerald-700', 'bg-amber-50 text-amber-700', 'bg-red-50 text-red-700'][project.key.charCodeAt(0) % 4]}`}
        >
          {project.key.slice(0, 2)}
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              <Link className="hover:text-blue-700" to={projectPath(project.id)}>
                {project.name}
              </Link>
            </h2>
            {project.archivedAt && (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">Archived</span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{project.key}</p>
        </div>
      </div>
      {!compact && (
        <p className="mt-4 line-clamp-2 min-h-10 text-sm text-slate-600 dark:text-slate-300">
          {project.description || 'No description.'}
        </p>
      )}
      <div>
        <ProjectMetrics id={project.id} />
        <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">Updated {formatDateTime(project.updatedAt)}</p>
      </div>
      <div className={`flex flex-wrap items-center gap-3 ${compact ? 'mt-4 lg:mt-0' : 'mt-5'}`}>
        <Link
          to={projectPath(project.id)}
          className="inline-flex rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          Open project →
        </Link>

        <ProjectArchiveAction project={project} />
        <Link
          to={projectPath(project.id, 'settings')}
          title="Project settings"
          aria-label={`Project settings for ${project.name}`}
          className={`absolute right-4 top-5 rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-blue-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-blue-300 ${compact ? 'lg:static' : ''}`}
        >
          <SettingsIcon />
        </Link>
      </div>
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
        <Dialog
          title="Create project"
          busy={createProject.isPending}
          onClose={() => {
            setFormError('');
            setShowCreate(false);
          }}
        >
          <form onSubmit={submit}>
            <div className="grid gap-4 md:grid-cols-2">
              <CountedField
                label="Project key"
                className="text-sm font-semibold text-slate-700"
                maxLength={10}
                value={form.key}
                onChange={(event) => setForm((current) => ({ ...current, key: event.target.value }))}

                required
              />
              <CountedField
                label="Name"
                className="text-sm font-semibold text-slate-700"
                maxLength={NAME_MAX}
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}

                required
              />
              <CountedField
                label="Description"
                className="text-sm font-semibold text-slate-700 md:col-span-2"
                maxLength={TEXT_MAX}
                value={form.description}
                onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}

                rows={3}
              />
            </div>
            {formError && <ErrorMessage error={formError} />}
            {createProject.error && <ErrorMessage error={createProject.error} />}
            <Button type="submit" className="mt-4" disabled={createProject.isPending}>
              {createProject.isPending ? 'Creating…' : 'Create project'}
            </Button>
          </form>
        </Dialog>
      )}

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="Search projects"
          maxLength={30}
          placeholder="Search by name or key"
          className="min-w-0 flex-1 basis-52 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div
          className="flex rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900"
          role="group"
          aria-label="Project status"
        >
          {(['Active', 'Archived', 'All'] as const).map((label) => (
            <button
              key={label}
              aria-pressed={scope === label}
              onClick={() => setScope(label)}
              className="rounded-md px-3 py-1.5 text-xs font-semibold text-slate-500 aria-pressed:bg-blue-50 aria-pressed:text-blue-700 dark:text-slate-400 dark:aria-pressed:bg-blue-950 dark:aria-pressed:text-blue-300"
            >
              {label}
            </button>
          ))}
        </div>
        <ViewSwitcher compact={compact} change={setCompact} alternative="List" />
      </div>
      {projectsQuery.isLoading && <LoadingState label="Loading projects…" />}
      {projectsQuery.isError && <ErrorMessage error={projectsQuery.error} />}
      {projectsQuery.data && visible.length === 0 && (
        <EmptyState
          title={search ? 'No matching projects' : scope === 'Archived' ? 'No archived projects' : 'No projects loaded'}
          description={
            search
              ? 'Try a different name or project key.'
              : scope === 'Archived'
                ? 'Archived projects will appear here.'
                : 'Create a project to begin.'
          }
        />
      )}
      {projectsQuery.data && visible.length > 0 && (
        <div className={compact ? 'space-y-3' : 'grid gap-5 md:grid-cols-2'}>{visible.map(projectCard)}</div>
      )}
    </PageShell>
  );
}
