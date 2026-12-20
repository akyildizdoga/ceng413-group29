import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../../api/queryClient';
import { appRouteObjects } from '../../app/routes';
import { statusRefetchInterval } from '../../api/useStatusQuery';
import { runKey } from '../runs/queries';

const projectId = '0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f';
const epicId = '1b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f';
const requirementId = '2b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f';
const unlinkedId = '3b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f';
const sharedRequirementId = '9b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f';
const testOneId = '4b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f';
const testTwoId = '5b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f';
const archivedTestId = 'ab6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f';
const runId = '6b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f';
const sprintId = 'cb6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f';
const otherProjectId = 'db6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f';
const otherRequirementId = 'eb6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f';
const otherTestId = 'fb6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f';

const project = {
  id: projectId,
  key: 'RIP',
  name: 'Ripple',
  description: '',
  archivedAt: null,
  createdAt: '2026-12-18T12:00:00Z',
  updatedAt: '2026-12-18T12:00:00Z',
};

function renderTraceability(path = `/projects/${projectId}/traceability`, queryClient = createQueryClient()) {
  const router = createMemoryRouter(appRouteObjects, { initialEntries: [path] });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, queryClient };
}

const otherProject = {
  ...project,
  id: otherProjectId,
  key: 'OPS',
  name: 'Operations',
};

interface FetchOptions {
  requirements?: boolean;
  currentStepAction?: string;
  runHistoryError?: boolean;
  sprint?: boolean;
  sprintMembershipError?: boolean;
  sprintMembershipPending?: boolean;
  runIsComplete?: () => boolean;
}

function setupFetch({
  requirements = true,
  currentStepAction = 'Enter valid credentials',
  runHistoryError = false,
  sprint = false,
  sprintMembershipError = false,
  sprintMembershipPending = false,
  runIsComplete = () => true,
}: FetchOptions = {}) {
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
    if (url === `/api/v1/projects/${projectId}/sprints`)
      return Promise.resolve(
        Response.json(
          sprint
            ? [
                {
                  id: sprintId,
                  projectId,
                  name: 'Release sprint',
                  goal: '',
                  startDate: '2026-12-01',
                  endDate: '2026-12-20',
                  state: 'completed',
                  startedAt: project.createdAt,
                  completedAt: project.updatedAt,
                  createdAt: project.createdAt,
                  updatedAt: project.updatedAt,
                },
              ]
            : [],
        ),
      );
    if (url === `/api/v1/sprints/${sprintId}/requirements`) {
      if (sprintMembershipPending)
        return new Promise((resolve) => {
          setTimeout(() => resolve(Response.json([{ id: requirementId }])), 30);
        });
      return Promise.resolve(
        sprintMembershipError
          ? Response.json({ message: 'membership unavailable' }, { status: 503 })
          : Response.json([{ id: requirementId }]),
      );
    }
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
              status: 'waiting',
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
            {
              id: sharedRequirementId,
              projectId,
              epicId,
              key: 'RIP-REQ-003',
              title: 'Use sign in from another screen',
              description: '',
              priority: 'medium',
              status: 'verified',
              archivedAt: null,
              createdAt: project.createdAt,
              updatedAt: project.updatedAt,
            },
          ]
        : [];
      return Promise.resolve(Response.json(data));
    }
    if (url === `/api/v1/requirements/${sharedRequirementId}/tests`)
      return Promise.resolve(Response.json([testCase(testOneId, 'RIP-TC-001', 'Valid credentials', 'passed')]));
    if (url === `/api/v1/requirements/${requirementId}/tests`)
      return Promise.resolve(
        Response.json([
          testCase(
            testOneId,
            'RIP-TC-001',
            'Valid credentials',
            currentStepAction !== 'Enter valid credentials' ? 'not_run' : runIsComplete() ? 'passed' : 'in_progress',
          ),
          testCase(testTwoId, 'RIP-TC-002', 'Invalid credentials', 'not_run'),
          testCase(archivedTestId, 'RIP-TC-ARCHIVED', 'Archived test', 'passed', project.updatedAt),
        ]),
      );
    if (url === `/api/v1/test-cases/${testOneId}/steps`)
      return Promise.resolve(
        Response.json([
          {
            id: '7b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f',
            testCaseId: testOneId,
            position: 1,
            action: currentStepAction,
            expectedResult: 'Dashboard opens',
            createdAt: project.createdAt,
            updatedAt: project.updatedAt,
          },
        ]),
      );
    if (url === `/api/v1/test-cases/${testTwoId}/steps`) return Promise.resolve(Response.json([]));
    if (url === `/api/v1/test-cases/${testOneId}/runs` && runHistoryError)
      return Promise.resolve(Response.json({ message: 'run history unavailable' }, { status: 503 }));
    if (url === `/api/v1/test-cases/${testOneId}/runs`)
      return Promise.resolve(
        Response.json([
          {
            id: runId,
            projectId,
            testCaseId: testOneId,
            sprintId: null,
            state: runIsComplete() ? 'completed' : 'in_progress',
            outcome: runIsComplete() ? 'passed' : 'in_progress',
            executedBy: 'QA analyst',
            notes: '',
            startedAt: project.createdAt,
            finishedAt: runIsComplete() ? project.updatedAt : null,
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
          state: runIsComplete() ? 'completed' : 'in_progress',
          outcome: runIsComplete() ? 'passed' : 'in_progress',
          executedBy: 'QA analyst',
          notes: '',
          startedAt: project.createdAt,
          finishedAt: runIsComplete() ? project.updatedAt : null,
          requirementIds: [requirementId],
          createdAt: project.createdAt,
          updatedAt: project.updatedAt,
          steps: [
            {
              id: '8b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f',
              runId,
              stepId: null,
              position: 1,
              actionSnapshot: 'Enter valid credentials',
              expectedSnapshot: 'Dashboard opens',
              outcome: runIsComplete() ? 'passed' : null,
              actualResult: runIsComplete() ? 'Dashboard displayed' : '',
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

function testCase(id: string, key: string, title: string, status: string, archivedAt: string | null = null) {
  return {
    id,
    projectId,
    key,
    title,
    preconditions: '',
    priority: 'medium',
    copiedFromId: null,
    archivedAt,
    status,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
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
    await screen.findAllByRole('link', { name: 'RIP-TC-001' });
    const rows = await screen.findAllByRole('row');
    const linkedRow = rows.find((candidate) => within(candidate).queryByRole('link', { name: 'RIP-REQ-001' }))!;
    expect(await within(linkedRow).findByText('Account access')).toBeInTheDocument();
    expect(within(linkedRow).getByText('Waiting for Tests')).toBeInTheDocument();
    fireEvent.click(within(linkedRow).getByRole('button', { name: 'Expand RIP-TC-001 details' }));

    expect(await screen.findByRole('region', { name: 'Test case RIP-TC-001' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'RIP-TC-002' })).toHaveAttribute(
      'href',
      `/projects/${projectId}/test-cases/${testTwoId}`,
    );
    expect(screen.getAllByText('Passed').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Not Run').length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Enter valid credentials')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText(/Dashboard opens/)).length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Open run' })).toHaveAttribute(
      'href',
      `/projects/${projectId}/runs/${runId}`,
    );
    expect(screen.getAllByRole('link', { name: 'RIP-TC-001' })[0]).toHaveAttribute(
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
    for (const column of [
      'Project',
      'Epic',
      'Sprint',
      'Requirement',
      'Test case',
      'Derived test status',
      'Latest run outcome',
    ]) {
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
    setupFetch({ requirements: false });
    renderTraceability();
    expect(await screen.findByText('No requirements yet')).toBeInTheDocument();
  });

  it('excludes archived linked tests and reuses one test link across multiple requirements', async () => {
    setupFetch();
    renderTraceability();

    expect((await screen.findAllByRole('link', { name: 'RIP-TC-001' })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'RIP-TC-ARCHIVED' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'RIP-TC-001' })).toHaveLength(2);
  });

  it('shows current derived E6 status separately from the historical latest run outcome', async () => {
    setupFetch({ currentStepAction: 'Step changed after the last run' });
    renderTraceability();

    await screen.findAllByRole('link', { name: 'RIP-TC-001' });
    const rows = await screen.findAllByRole('row');
    const row = rows.find(
      (candidate) =>
        within(candidate).queryByRole('link', { name: 'RIP-TC-001' }) &&
        within(candidate).queryByRole('link', { name: 'RIP-REQ-001' }),
    );
    expect(row).toBeDefined();
    const cells = within(row!).getAllByRole('cell');
    expect(within(cells[5]!).getByText('Not Run')).toBeInTheDocument();
    expect(within(cells[6]!).getByText('Passed')).toBeInTheDocument();
  });

  it('shows membership and run-history errors instead of missing or unexecuted values', async () => {
    setupFetch({ sprint: true, sprintMembershipError: true, runHistoryError: true });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderTraceability(undefined, queryClient);

    await screen.findByRole('table', { name: 'Project traceability matrix' });
    expect((await screen.findAllByText('Sprint membership unavailable')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('Run history unavailable')).length).toBeGreaterThan(0);
  });

  it('shows a loading state while sprint membership is unresolved', async () => {
    setupFetch({ sprint: true, sprintMembershipPending: true });
    renderTraceability();
    expect((await screen.findAllByText('Loading sprint membership…')).length).toBeGreaterThan(0);
  });

  it('keeps expanded run details polling and refreshes them when an in-progress run completes', async () => {
    let complete = false;
    const fetchSpy = setupFetch({ runIsComplete: () => complete });
    const { queryClient } = renderTraceability();
    await screen.findAllByRole('link', { name: 'RIP-TC-001' });
    const rows = await screen.findAllByRole('row');
    const linkedRow = rows.find((row) => within(row).queryByRole('link', { name: 'RIP-REQ-001' }))!;
    fireEvent.click(within(linkedRow).getByRole('button', { name: 'Expand RIP-TC-001 details' }));

    const runDetails = await screen.findByRole('region', { name: 'Test case RIP-TC-001' });
    expect(await within(runDetails).findByText('In progress')).toBeInTheDocument();
    const detailQuery = queryClient.getQueryCache().find({ queryKey: runKey(projectId, runId) });
    const detailRefetchInterval = (detailQuery?.options as { refetchInterval?: unknown } | undefined)?.refetchInterval;
    expect(typeof detailRefetchInterval).toBe('function');
    expect((detailRefetchInterval as (query: typeof detailQuery) => unknown)(detailQuery)).toBe(
      statusRefetchInterval(),
    );

    complete = true;
    await queryClient.invalidateQueries({ queryKey: runKey(projectId, runId), exact: true });
    expect(await within(runDetails).findByText('Dashboard displayed')).toBeInTheDocument();
    expect(within(runDetails).getAllByText('Passed').length).toBeGreaterThan(0);
    expect(fetchSpy).toHaveBeenCalledWith(`/api/v1/runs/${runId}`, expect.anything());
  });

  it('keeps project data and links isolated in the workspace matrix', async () => {
    const otherEpicId = '0c6f8a52-3c1e-4d6a-9f0e-1a2b3c4d6e5f';
    const otherEpicKey = 'OPS-EP-001';
    const otherRequirement = {
      id: otherRequirementId,
      projectId: otherProjectId,
      epicId: otherEpicId,
      key: 'OPS-REQ-001',
      title: 'Queue an operation',
      description: '',
      priority: 'medium',
      status: 'waiting',
      archivedAt: null,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    };
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url === '/api/v1/meta')
        return Promise.resolve(Response.json({ name: 'Ripple', version: '1.2.3', database: 'up' }));
      if (url === '/api/v1/projects') return Promise.resolve(Response.json([project, otherProject]));
      if (url === `/api/v1/projects/${projectId}/requirements`) return Promise.resolve(Response.json([]));
      if (url === `/api/v1/projects/${otherProjectId}/requirements`)
        return Promise.resolve(Response.json([otherRequirement]));
      if (url === `/api/v1/projects/${projectId}/epics`) return Promise.resolve(Response.json([]));
      if (url === `/api/v1/projects/${otherProjectId}/epics`)
        return Promise.resolve(
          Response.json([
            {
              id: otherEpicId,
              projectId: otherProjectId,
              key: otherEpicKey,
              title: 'Operations',
              description: '',
              priority: 'medium',
              position: 1,
              archivedAt: null,
              createdAt: project.createdAt,
              updatedAt: project.updatedAt,
            },
          ]),
        );
      if (url === `/api/v1/projects/${projectId}/sprints` || url === `/api/v1/projects/${otherProjectId}/sprints`)
        return Promise.resolve(Response.json([]));
      if (url === `/api/v1/requirements/${otherRequirementId}/tests`)
        return Promise.resolve(
          Response.json(
            [testCase(otherTestId, 'OPS-TC-001', 'Queue operation', 'not_run')].map((item) => ({
              ...item,
              projectId: otherProjectId,
            })),
          ),
        );
      if (url === `/api/v1/test-cases/${otherTestId}/runs`) return Promise.resolve(Response.json([]));
      return Promise.resolve(Response.json([]));
    });
    renderTraceability('/?section=traceability');

    const otherRequirementLink = await screen.findByRole('link', { name: 'OPS-REQ-001' });
    expect(otherRequirementLink).toHaveAttribute(
      'href',
      `/projects/${otherProjectId}/requirements/${otherRequirementId}`,
    );
    expect(screen.getByRole('link', { name: 'OPS-TC-001' })).toHaveAttribute(
      'href',
      `/projects/${otherProjectId}/test-cases/${otherTestId}`,
    );
    expect(screen.getAllByText('Operations').length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: 'RIP-REQ-001' })).not.toBeInTheDocument();
  });
});
