import { lazy } from 'react';
import { createBrowserRouter, Navigate, useSearchParams, type RouteObject } from 'react-router';
import { AppLayout } from './AppLayout';
import { NotFoundPage } from './NotFoundPage';
import { useSelectedSection } from './projectSections';

import { RunPage } from '../features/runs/RunPage';
import { SprintBoardPage } from '../features/sprints/SprintBoardPage';
import { SprintsPage } from '../features/sprints/SprintsPage';
import { TestCaseDetailPage } from '../features/test-cases/TestCaseDetailPage';
import { TestCasesPage } from '../features/test-cases/TestCasesPage';

const ProjectsPage = lazy(async () => ({ default: (await import('../features/projects/ProjectsPage')).ProjectsPage }));
const EpicsPage = lazy(async () => ({ default: (await import('../features/epics/EpicsPage')).EpicsPage }));
const WorkspaceEpicsPage = lazy(async () => ({
  default: (await import('../features/epics/WorkspaceEpicsPage')).WorkspaceEpicsPage,
}));
const WorkspaceRequirementsPage = lazy(async () => ({
  default: (await import('../features/requirements/WorkspaceRequirementsPage')).WorkspaceRequirementsPage,
}));
const WorkspaceSprintsPage = lazy(async () => ({
  default: (await import('../features/sprints/WorkspaceSprintsPage')).WorkspaceSprintsPage,
}));
const TraceabilityPage = lazy(async () => ({
  default: (await import('../features/traceability/TraceabilityPage')).TraceabilityPage,
}));
const RequirementDetailPage = lazy(async () => ({
  default: (await import('../features/requirements/RequirementDetailPage')).RequirementDetailPage,
}));
const RequirementsPage = lazy(async () => ({
  default: (await import('../features/requirements/RequirementsPage')).RequirementsPage,
}));
const ProjectSettingsPage = lazy(async () => ({
  default: (await import('../features/projects/ProjectSettingsPage')).ProjectSettingsPage,
}));

const ProjectDashboardPage = lazy(async () => ({
  default: (await import('../features/dashboard/ProjectDashboardPage')).ProjectDashboardPage,
}));

function WorkspacePage() {
  const section = useSelectedSection();
  const [params] = useSearchParams();
  if (section?.id === 'epics') return <WorkspaceEpicsPage />;
  if (section?.id === 'requirements') return <WorkspaceRequirementsPage />;
  if (section?.id === 'sprints') return <WorkspaceSprintsPage />;
  if (section?.id === 'traceability') return <TraceabilityPage />;
  if (params.get('section') === 'projects') return <ProjectsPage />;
  return !section || section.id === 'dashboard' ? <ProjectDashboardPage /> : <ProjectsPage />;
}

export const appRouteObjects: RouteObject[] = [
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <WorkspacePage /> },
      { path: 'projects', element: <Navigate to="/" replace /> },
      { path: 'projects/:projectId', element: <ProjectDashboardPage /> },
      { path: 'projects/:projectId/settings', element: <ProjectSettingsPage /> },
      { path: 'projects/:projectId/epics', element: <EpicsPage /> },
      { path: 'projects/:projectId/requirements', element: <RequirementsPage /> },
      {
        path: 'projects/:projectId/requirements/:requirementId',
        element: <RequirementDetailPage />,
      },
      { path: 'projects/:projectId/test-cases', element: <TestCasesPage /> },
      { path: 'projects/:projectId/traceability', element: <TraceabilityPage /> },
      {
        path: 'projects/:projectId/test-cases/:testCaseId',
        element: <TestCaseDetailPage />,
      },
      { path: 'projects/:projectId/runs/:runId', element: <RunPage /> },
      { path: 'projects/:projectId/sprints', element: <SprintsPage /> },
      {
        path: 'projects/:projectId/sprints/:sprintId',
        element: <SprintBoardPage />,
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export function createAppRouter() {
  return createBrowserRouter(appRouteObjects);
}
