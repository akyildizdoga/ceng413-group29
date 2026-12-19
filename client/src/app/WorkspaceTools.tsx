import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { useQueries } from '@tanstack/react-query';
import { TITLE_MAX } from '@ripple/shared';
import { useProjects, useProject } from '../features/projects/queries';
import { epicsQuery } from '../features/epics/queries';
import { requirementsQuery } from '../features/requirements/queries';
import { Dialog } from '../components/ui/Dialog';
import { projectPath, projectSections, useSelectedSection } from './projectSections';

function WorkspaceSearch({ close }: { close: () => void }) {
  const [term, setTerm] = useState('');
  const search = term.trim().toLowerCase();
  const projects = useProjects(false);
  const ids = search ? (projects.data ?? []).map((p) => p.id) : [];
  const epics = useQueries({ queries: ids.map((id) => epicsQuery(id, false)) });
  const requirements = useQueries({ queries: ids.map((id) => requirementsQuery(id, { includeArchived: false })) });
  const sources = [projects, ...epics, ...requirements];
  const results = [
    ...(projects.data ?? []).map((p) => ({ key: p.key, title: p.name, to: projectPath(p.id), kind: 'Project' })),
    ...epics.flatMap((q) =>
      (q.data ?? []).map((e) => ({
        key: e.key,
        title: e.title,
        to: projectPath(e.projectId, 'epics') + '?epic=' + e.id,
        kind: 'Epic',
      })),
    ),
    ...requirements.flatMap((q) =>
      (q.data ?? []).map((r) => ({
        key: r.key,
        title: r.title,
        to: projectPath(r.projectId, 'requirements') + '/' + r.id,
        kind: 'Requirement',
      })),
    ),
  ].filter((row) => (row.key + ' ' + row.title).toLowerCase().includes(search));
  return (
    <Dialog title="Search workspace" onClose={close}>
      <input
        type="search"
        aria-label="Search workspace"
        className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm"
        maxLength={TITLE_MAX}
        placeholder="Project, epic or requirement name or key"
        value={term}
        onChange={(e) => setTerm(e.target.value)}
      />
      <div className="mt-4 max-h-[52vh] overflow-auto text-sm">
        {sources.some((q) => q.isError) && (
          <p role="alert" className="text-red-700">
            Some results could not be loaded.
          </p>
        )}
        {sources.some((q) => q.isPending) ? <p>Searching…</p> : !results.length && <p>No matches found.</p>}
        {results.map((row) => (
          <Link
            key={row.to}
            to={row.to}
            onClick={close}
            className="flex items-center justify-between gap-3 rounded-lg p-3 hover:bg-slate-50"
          >
            <span className="min-w-0 break-words">
              <span className="mr-2 text-xs font-semibold text-blue-700">{row.key}</span>
              {row.title}
            </span>
            <span className="text-xs text-slate-500">{row.kind}</span>
          </Link>
        ))}
      </div>
    </Dialog>
  );
}

export function WorkspaceTools() {
  const [open, setOpen] = useState(false);
  const { projectId } = useParams();
  const { pathname } = useLocation();

  const selected = useSelectedSection();
  const project = useProject(projectId ?? '');
  const [, , , segment, detail] = pathname.split('/');
  const section = projectId ? projectSections.find((s) => s.id === (segment ?? 'dashboard'))?.label : selected?.label;
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === 'k' &&
        !document.querySelector('dialog[open]')
      ) {
        event.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  }, []);
  return (
    <>
      <nav
        aria-label="Breadcrumb"
        className="ml-6 hidden min-w-0 items-center gap-2 border-l border-slate-200 pl-5 text-sm text-slate-500 md:flex"
      >
        <Link to="/" className="hover:text-blue-700">
          Home
        </Link>
        {projectId && (
          <>
            <span>/</span>
            <Link className="max-w-44 truncate hover:text-blue-700" to={projectPath(projectId)}>
              {project.data?.name ?? 'Project'}
            </Link>
          </>
        )}
        <span>/</span>
        {detail && segment === 'requirements' && projectId ? (
          <>
            <Link to={projectPath(projectId, 'requirements')}>Requirements</Link>
            <span>/</span>
            <span>Detail</span>
          </>
        ) : (
          <span className="truncate font-medium text-slate-700">
            {section ?? (segment === 'runs' ? 'Test run' : 'Projects')}
          </span>
        )}
      </nav>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search workspace"
        title="Search workspace (Ctrl or ⌘ + K)"
        className="ml-auto flex shrink-0 items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500 hover:border-blue-300"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className="size-4"
        >
          <circle cx="10" cy="10" r="7" />
          <path d="m15 15 6 6" />
        </svg>
        <span className="hidden sm:inline">Search workspace</span>
        <kbd className="hidden text-xs lg:inline">Ctrl K</kbd>
      </button>
      {open && <WorkspaceSearch close={() => setOpen(false)} />}
    </>
  );
}
