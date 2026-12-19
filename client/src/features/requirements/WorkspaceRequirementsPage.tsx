import { useQueries } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { PriorityBadge } from '../../components/ui/PriorityBadge';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { ViewSwitcher } from '../../components/ui/ViewSwitcher';
import { useProjects } from '../projects/queries';
import { epicsQuery } from '../epics/queries';
import { RequirementFilters, filterLinks, type LibraryFilters } from './RequirementFilters';
import { RequirementTable } from './RequirementTable';
import { requirementsQuery, sprintsQuery } from './queries';
import { statusRefetchInterval } from '../../api/useStatusQuery';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Dialog } from '../../components/ui/Dialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { projectPath } from '../../app/projectSections';

export function WorkspaceRequirementsPage() {
  const navigate = useNavigate();
  const projects = useProjects(false);
  const activeProjects = projects.data ?? [];
  const [filters, setFilters] = useState<LibraryFilters>({ includeArchived: false });
  const [table, setTable] = useState(true);
  const [showProjectPicker, setShowProjectPicker] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const { linked, ...queryFilter } = filters;
  const requirementQueries = useQueries({
    queries: activeProjects.map((project) => ({
      ...requirementsQuery(project.id, queryFilter),
      refetchInterval: statusRefetchInterval,
      refetchIntervalInBackground: false,
    })),
  });
  const epicQueries = useQueries({ queries: activeProjects.map((project) => epicsQuery(project.id, false)) });
  const sprintQueries = useQueries({ queries: activeProjects.map((project) => sprintsQuery(project.id)) });
  const requirements = requirementQueries.flatMap((query) => query.data ?? []);
  const rows = filterLinks(requirements, linked);
  const epics = epicQueries.flatMap((query) => query.data ?? []);
  const sprints = sprintQueries.flatMap((query) => query.data ?? []);
  const dataLoading =
    projects.isPending ||
    requirementQueries.some((query) => query.isPending) ||
    epicQueries.some((query) => query.isPending) ||
    sprintQueries.some((query) => query.isPending);
  const dataError =
    projects.error ??
    requirementQueries.find((query) => query.error)?.error ??
    epicQueries.find((query) => query.error)?.error ??
    sprintQueries.find((query) => query.error)?.error;

  function beginCreate() {
    if (activeProjects.length === 1) {
      void navigate(projectPath(activeProjects[0]!.id, 'requirements') + '?create=1');
    } else {
      setSelectedProjectId(activeProjects[0]?.id ?? '');
      setShowProjectPicker(true);
    }
  }

  function continueCreate() {
    if (!selectedProjectId) return;
    void navigate(projectPath(selectedProjectId, 'requirements') + '?create=1');
    setShowProjectPicker(false);
  }

  return (
    <PageShell
      title="Requirements"
      subtitle="Browse requirements by epic, linked tests and verification status."
      action={
        <Button disabled={!activeProjects.length} onClick={beginCreate}>
          + Create requirement
        </Button>
      }
    >
      <RequirementFilters filters={filters} change={setFilters} epics={epics} sprints={sprints} />
      {dataError && <ErrorMessage error={dataError} />}
      {dataLoading && <LoadingState label="Loading requirements…" />}
      {!dataLoading && !dataError && (
        <Card className="overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
            <h2 className="text-sm font-semibold">All requirements</h2>
            <span
              className="rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700"
              aria-live="polite"
            >
              {rows.length}
            </span>
            <div className="ml-auto">
              <ViewSwitcher compact={table} change={setTable} alternative="Table" />
            </div>
          </div>
          {rows.length && table ? (
            <RequirementTable items={rows} epics={epics} projects={activeProjects} sprints={sprints} />
          ) : rows.length ? (
            <div className="grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-3">
              {rows.map((row) => {
                const project = activeProjects.find((candidate) => candidate.id === row.projectId);
                return (
                  <Card key={row.id} className="p-4">
                    <Link to={projectPath(row.projectId, 'requirements') + '/' + row.id} className="block">
                      <p className="text-xs font-medium text-slate-500">
                        {project?.name ?? 'Project'} · {project?.key ?? '—'} · {row.key}
                      </p>
                      <h3 className="mt-1 font-semibold text-slate-900">{row.title}</h3>
                      {row.description && <p className="mt-1 line-clamp-2 text-sm text-slate-500">{row.description}</p>}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <StatusBadge status={row.status} />
                        <PriorityBadge priority={row.priority} />
                      </div>
                    </Link>
                  </Card>
                );
              })}
            </div>
          ) : (
            <EmptyState title="No requirements loaded" description="Create a requirement or change the filters." />
          )}
        </Card>
      )}
      {showProjectPicker && (
        <Dialog title="Choose a project" onClose={() => setShowProjectPicker(false)}>
          <label className="text-sm font-semibold text-slate-700">
            Project
            <select
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              value={selectedProjectId}
              onChange={(event) => setSelectedProjectId(event.target.value)}
            >
              {activeProjects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.key} — {project.name}
                </option>
              ))}
            </select>
          </label>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowProjectPicker(false)}>
              Cancel
            </Button>
            <Button disabled={!selectedProjectId} onClick={continueCreate}>
              Continue
            </Button>
          </div>
        </Dialog>
      )}
    </PageShell>
  );
}
