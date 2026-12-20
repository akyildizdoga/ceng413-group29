import { fireEvent, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { ProjectDashboardPage } from './ProjectDashboardPage';

const projectId = '0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f';
const sprintId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const requirementId = '9e8a17b2-2f0a-4e5d-a1c8-6f4623d7289e';
const testCaseId = '1b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f';
const createdAt = '2026-12-18T12:00:00Z';

const project = {
  id: projectId,
  key: 'RIP',
  name: 'Ripple project',
  description: 'Project description',
  archivedAt: null,
  createdAt,
  updatedAt: createdAt,
};

const requirement = {
  id: requirementId,
  projectId,
  epicId: '2b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f',
  key: 'RIP-REQ-001',
  title: 'Verified requirement',
  description: '',
  priority: 'high',
  status: 'verified',
  archivedAt: null,
  createdAt,
  updatedAt: createdAt,
};

const sprint = {
  id: sprintId,
  projectId,
  name: 'December sprint',
  goal: 'Finish the release',
  startDate: '2026-12-01',
  endDate: '2026-12-20',
  state: 'active',
  startedAt: createdAt,
  completedAt: null,
  createdAt,
  updatedAt: createdAt,
};

const testCase = {
  id: testCaseId,
  projectId,
  key: 'RIP-TC-001',
  title: 'Release test',
  preconditions: '',
  priority: 'medium',
  copiedFromId: null,
  archivedAt: null,
  status: 'passed',
  createdAt,
  updatedAt: createdAt,
};

function renderProjectDashboard() {
  return renderWithProviders(
    <Routes>
      <Route path="/projects/:projectId" element={<ProjectDashboardPage />} />
      <Route path="/projects/:projectId/requirements/:requirementId" element={<h1>Requirement detail</h1>} />
    </Routes>,
    { initialEntries: [`/projects/${projectId}`] },
  );
}

describe('ProjectDashboardPage', () => {
  it('shows real project, requirement, test and active sprint progress data', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === `/api/v1/projects/${projectId}`) return Response.json(project);
      if (url === `/api/v1/projects/${projectId}/requirements`) return Response.json([requirement]);
      if (url === `/api/v1/projects/${projectId}/epics`) return Response.json([]);
      if (url === `/api/v1/projects/${projectId}/sprints`) return Response.json([sprint]);
      if (url === `/api/v1/projects/${projectId}/test-cases`) return Response.json([testCase]);
      if (url === `/api/v1/sprints/${sprintId}/board`)
        return Response.json({
          sprint,
          requirements: [requirement],
          progress: {
            total: 1,
            counts: { no_tests: 0, waiting: 0, failed: 0, verified: 1 },
            verifiedPercent: 100,
            health: 'all_verified',
          },
        });
      return new Response(null, { status: 404 });
    });

    renderProjectDashboard();

    expect(await screen.findByText(/RIP · Ripple project/)).toBeInTheDocument();
    const metrics = screen.getByRole('region', { name: 'Test case status' });
    expect(within(metrics).getByText('Passed')).toBeInTheDocument();
    expect(within(metrics).getByText('1')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Active · December sprint' })).toHaveAttribute(
      'href',
      `/projects/${projectId}/sprints/${sprintId}`,
    );
    expect(screen.getByText('100% verified · 1 requirements')).toBeInTheDocument();
    expect(screen.getByText('All verified')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'View all' }));
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Requirement status' })).getByRole('link', {
        name: /RIP-REQ-001Verified requirement/,
      }),
    );
    expect(await screen.findByRole('heading', { name: 'Requirement detail' })).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(`/api/v1/sprints/${sprintId}/board`, expect.anything());
  });

  it('handles a project without requirements, tests, or an active sprint', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === `/api/v1/projects/${projectId}`) return Response.json(project);
      if (url.endsWith('/requirements')) return Response.json([]);
      if (url.endsWith('/epics') || url.endsWith('/sprints') || url.endsWith('/test-cases')) return Response.json([]);
      return new Response(null, { status: 404 });
    });

    renderProjectDashboard();

    expect(await screen.findByText('No active requirements yet.')).toBeInTheDocument();
    expect(screen.getByText('No active test cases yet.')).toBeInTheDocument();
    expect(screen.getByText('No active sprint.')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });
});
