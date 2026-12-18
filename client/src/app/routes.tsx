import { createBrowserRouter, type RouteObject } from 'react-router';
import { AppLayout } from './AppLayout';
import { NotFoundPage } from './NotFoundPage';
import { ProjectDashboardPage } from '../features/dashboard/ProjectDashboardPage';
import { EpicsPage } from '../features/epics/EpicsPage';
import { ProjectsPage } from '../features/projects/ProjectsPage';
import { ProjectSettingsPage } from '../features/projects/ProjectSettingsPage';
import { RequirementDetailPage } from '../features/requirements/RequirementDetailPage';
import { RequirementsPage } from '../features/requirements/RequirementsPage';
import { RunPage } from '../features/runs/RunPage';
import { SprintBoardPage } from '../features/sprints/SprintBoardPage';
import { SprintsPage } from '../features/sprints/SprintsPage';
import { TestCaseDetailPage } from '../features/test-cases/TestCaseDetailPage';
import { TestCasesPage } from '../features/test-cases/TestCasesPage';

export const appRouteObjects: RouteObject[] = [
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <ProjectsPage /> },
      { path: 'projects/:projectId', element: <ProjectDashboardPage /> },
      { path: 'projects/:projectId/settings', element: <ProjectSettingsPage /> },
      { path: 'projects/:projectId/epics', element: <EpicsPage /> },
      { path: 'projects/:projectId/requirements', element: <RequirementsPage /> },
      {
        path: 'projects/:projectId/requirements/:requirementId',
        element: <RequirementDetailPage />,
      },
      { path: 'projects/:projectId/test-cases', element: <TestCasesPage /> },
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
