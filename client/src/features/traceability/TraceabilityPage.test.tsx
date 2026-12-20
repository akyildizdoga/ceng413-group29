import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../../api/queryClient';
import { appRouteObjects } from '../../app/routes';

const projectId = '0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f';
const epicId = '1b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f';
const requirementId = '2b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f';
const unlinkedId = '3b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f';
const testOneId = '4b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f';
const testTwoId = '5b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f';
const runId = '6b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f';

const project = {
  id: projectId,
  key: 'RIP',
  name: 'Ripple',
  description: '',
  archivedAt: null,
  createdAt: '2026-12-18T12:00:00Z',
  updatedAt: '2026-12-18T12:00:00Z',
};

function renderTraceability(path = `/projects/${projectId}/traceability`) {
  const router = createMemoryRouter(appRouteObjects, { initialEntries: [path] });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

function setupFetch(requirements = true) {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
    const url = String(input);
    if (url === '/api/v1/meta')
      return Promise.resolve(Response.json({ name: 'Ripple', version: '1.2.3', database: 'up' }));
    if (url === '/api/v1/projects') return Promise.resolve(Response.json([project]));
    if (url === `/api/v1/projects/${projectId}`) return Promise.resolve(Response.json(project));
    if (
      url === `/api/v1/projects/${projectId}/epics` ||
      url === `/api/v1/projects/${projectId}/epics?includeArchived=true`
    )
      return Promise.resolve(
        Response.json([
          {
            id: epicId,
            projectId,
            key: 'RIP-EP-001',
            title: 'Account access',
            description: '',
            priority: 'high',
            position: 1,
            archivedAt: null,
            createdAt: project.createdAt,
            updatedAt: project.updatedAt,
          },
        ]),
      );
    if (url === `/api/v1/projects/${projectId}/sprints`) return Promise.resolve(Response.json([]));
    if (url.startsWith(`/api/v1/projects/${projectId}/requirements`)) {
      const data = requirements
        ? [
            {
              id: requirementId,
              projectId,
              epicId,
              key: 'RIP-REQ-001',
              title: 'Sign in securely',
              description: 'Users can sign in',
              priority: 'high',
              status: 'verified',
              archivedAt: null,
              createdAt: project.createdAt,
              updatedAt: project.updatedAt,
            },
            {
              id: unlinkedId,
              projectId,
              epicId,
              key: 'RIP-REQ-002',
              title: 'Reset a password',
              description: '',
              priority: 'low',
              status: 'no_tests',
              archivedAt: null,
              createdAt: project.createdAt,
              updatedAt: project.updatedAt,
            },
          ]
        : [];
      return Promise.resolve(Response.json(data));
    }
    if (url === `/api/v1/requirements/${requirementId}/tests`)
      return Promise.resolve(
        Response.json([
          {
            id: testOneId,
            projectId,
            key: 'RIP-TC-001',
            title: 'Valid credentials',
            preconditions: '',
            priority: 'high',
            copiedFromId: null,
            archivedAt: null,
            status: 'passed',
            createdAt: project.createdAt,
            updatedAt: project.updatedAt,
          },
          {
            id: testTwoId,
            projectId,
            key: 'RIP-TC-002',
            title: 'Invalid credentials',
            preconditions: '',
            priority: 'medium',
            copiedFromId: null,
            archivedAt: null,
            status: 'failed',
            createdAt: project.createdAt,
            updatedAt: project.updatedAt,
          },
        ]),
      );
    if (url === `/api/v1/test-cases/${testOneId}/steps`)
      return Promise.resolve(
        Response.json([
          {
            id: '7b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f',
            testCaseId: testOneId,
            position: 1,
            action: 'Enter valid credentials',
            expectedResult: 'Dashboard opens',
            createdAt: project.createdAt,
            updatedAt: project.updatedAt,
          },
        ]),
      );
    if (url === `/api/v1/test-cases/${testTwoId}/steps`) return Promise.resolve(Response.json([]));
    if (url === `/api/v1/test-cases/${testOneId}/runs`)
      return Promise.resolve(
        Response.json([
          {
            id: runId,
            projectId,
            testCaseId: testOneId,
            sprintId: null,
            state: 'completed',
            outcome: 'passed',
            executedBy: 'QA analyst',
            notes: '',
            startedAt: project.createdAt,
            finishedAt: project.updatedAt,
            requirementIds: [requirementId],
            createdAt: project.createdAt,
            updatedAt: project.updatedAt,
          },
        ]),
      );
    if (url === `/api/v1/test-cases/${testTwoId}/runs`) return Promise.resolve(Response.json([]));
    if (url === `/api/v1/runs/${runId}`)
      return Promise.resolve(
        Response.json({
          id: runId,
          projectId,
          testCaseId: testOneId,
          sprintId: null,
          state: 'completed',
          outcome: 'passed',
          executedBy: 'QA analyst',
          notes: '',
          startedAt: project.createdAt,
          finishedAt: project.updatedAt,
          requirementIds: [requirementId],
          createdAt: project.createdAt,
          updatedAt: project.updatedAt,
          steps: [
            {
              id: '8b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f',
              runId,
              stepId: null,
              position: 1,
              actionSnapshot: 'Enter valid credentials (snapshot)',
              expectedSnapshot: 'Dashboard opens (snapshot)',
              outcome: 'passed',
              actualResult: 'Dashboard displayed',
              comment: '',
              recordedBy: 'QA analyst',
              recordedAt: project.updatedAt,
            },
          ],
        }),
      );
    return Promise.resolve(Response.json([]));
  });
  return fetchSpy;
}

describe('TraceabilityPage', () => {
  it('shows unlinked requirements and expands every linked test with latest run snapshots and detail links', async () => {
    setupFetch();
    renderTraceability();

    expect(await screen.findByRole('heading', { name: 'Traceability Matrix' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'RIP-REQ-002' })).toHaveAttribute(
      'href',
      `/projects/${projectId}/requirements/${unlinkedId}`,
    );
    const linkedRow = (await screen.findByRole('button', { name: 'Expand RIP-TC-001 details' })).closest('tr')!;
    expect(await within(linkedRow).findByText('Account access')).toBeInTheDocument();
    expect(within(linkedRow).getByText('Verified')).toBeInTheDocument();
    fireEvent.click(within(linkedRow).getByRole('button', { name: 'Expand RIP-TC-001 details' }));

    expect(await screen.findByRole('region', { name: 'Test case RIP-TC-001' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'RIP-TC-002' })).toHaveAttribute(
      'href',
      `/projects/${projectId}/test-cases/${testTwoId}`,
    );
    expect(screen.getAllByText('Passed').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Failed').length).toBeGreaterThan(0);
    expect(await screen.findByText('Enter valid credentials')).toBeInTheDocument();
    expect(await screen.findByText('Enter valid credentials (snapshot)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open run' })).toHaveAttribute(
      'href',
      `/projects/${projectId}/runs/${runId}`,
    );
    expect(screen.getByRole('link', { name: 'RIP-TC-001' })).toHaveAttribute(
      'href',
      `/projects/${projectId}/test-cases/${testOneId}`,
    );
    expect(screen.getByText(/separate from current test definitions/)).toBeInTheDocument();
  });

  it('opens the workspace matrix directly with project, epic, sprint, requirement, test and status columns', async () => {
    setupFetch();
    renderTraceability('/?section=traceability');

    expect(await screen.findByRole('table', { name: 'Project traceability matrix' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Traceability project' })).not.toBeInTheDocument();
    for (const column of ['Project', 'Epic', 'Sprint', 'Requirement', 'Test case', 'Latest test status']) {
      expect(screen.getByRole('columnheader', { name: column })).toBeInTheDocument();
    }
    expect(screen.getAllByText('Ripple').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: /RIP-REQ-001/ })[0]).toHaveAttribute(
      'href',
      `/projects/${projectId}/requirements/${requirementId}`,
    );
  });

  it('passes combined filters to the existing requirements query and clears them', async () => {
    const fetchSpy = setupFetch();
    renderTraceability();
    await screen.findByRole('heading', { name: 'Traceability Matrix' });
    await screen.findByRole('link', { name: /RIP-REQ-001/ });

    fireEvent.change(screen.getByLabelText('Search requirements'), {
      target: { value: 'sign in' },
    });
    fireEvent.change(await screen.findByRole('combobox', { name: 'Filter priority' }), { target: { value: 'high' } });
    await waitFor(() => {
      expect(fetchSpy.mock.calls.some(([input]) => String(input).includes('priority=high&q=sign+in'))).toBe(true);
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Clear filters' }));
    expect(screen.getByLabelText('Search requirements')).toHaveValue('');
    expect(screen.getByRole('combobox', { name: 'Filter priority' })).toHaveValue('');
  });

  it('shows project-scoped empty state when no requirements exist', async () => {
    setupFetch(false);
    renderTraceability();
    expect(await screen.findByText('No requirements yet')).toBeInTheDocument();
  });
});
