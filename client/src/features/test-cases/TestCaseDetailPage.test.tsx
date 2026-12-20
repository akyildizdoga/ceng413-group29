import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { testCaseWithStatusSchema, testStepSchema } from '@ripple/shared';
import { act } from '@testing-library/react';
import { renderWithProviders } from '../../test/render';
import { projectKey } from '../../api/queryKeys';
import { TestCaseDetailPage } from './TestCaseDetailPage';

const projectId = '0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f';
const testCaseId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const testCase = testCaseWithStatusSchema.parse({
  id: testCaseId,
  projectId,
  key: 'RIP-TC-001',
  title: 'Checkout',
  preconditions: '',
  priority: 'high',
  copiedFromId: null,
  archivedAt: null,
  createdAt: '2026-12-20T12:00:00Z',
  updatedAt: '2026-12-20T12:00:00Z',
  status: 'not_run',
});
const steps = [
  testStepSchema.parse({
    id: '1c9e6679-7425-40de-944b-e07fc1f90ae7',
    testCaseId,
    position: 1,
    action: 'Open',
    expectedResult: 'Opens',
    createdAt: '2026-12-20T12:00:00Z',
    updatedAt: '2026-12-20T12:00:00Z',
  }),
  testStepSchema.parse({
    id: '2c9e6679-7425-40de-944b-e07fc1f90ae7',
    testCaseId,
    position: 2,
    action: 'Submit',
    expectedResult: 'Saved',
    createdAt: '2026-12-20T12:00:00Z',
    updatedAt: '2026-12-20T12:00:00Z',
  }),
];

beforeEach(() => {
  vi.restoreAllMocks();
});

function mockDetail(extra: { testCase?: unknown; steps?: unknown } = {}) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const path = typeof input === 'string' ? input : input instanceof Request ? input.url : input.toString();
    if (path.endsWith(`/test-cases/${testCaseId}/requirements`) || path.endsWith('/requirements'))
      return Response.json([]);
    if (path.endsWith(`/test-cases/${testCaseId}/steps`)) return Response.json(extra.steps ?? steps);
    if (path.endsWith(`/test-cases/${testCaseId}`)) return Response.json(extra.testCase ?? testCase);
    if (path.includes('/sprints') || path.includes('/runs')) return Response.json([]);
    return Response.json([]);
  });
}

describe('TestCaseDetailPage', () => {
  it('passes the real step count to Start Run and enables it', async () => {
    mockDetail();
    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/test-cases/:testCaseId" element={<TestCaseDetailPage />} />
      </Routes>,
      { initialEntries: [`/projects/${projectId}/test-cases/${testCaseId}`] },
    );

    expect(await screen.findByRole('heading', { name: 'Checkout' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start run' })).toBeEnabled();
  });

  it('reorders steps and sends the new id order', async () => {
    const fetchSpy = mockDetail();
    let sent: unknown;
    fetchSpy.mockImplementation(async (input, init) => {
      const path = typeof input === 'string' ? input : input instanceof Request ? input.url : input.toString();
      if (init?.method === 'PUT' && path.endsWith(`/test-cases/${testCaseId}/steps/order`)) {
        sent = JSON.parse(String(init.body));
        return new Response(null, { status: 204 });
      }
      if (path.endsWith(`/test-cases/${testCaseId}/steps`)) return Response.json(steps);
      if (path.endsWith(`/test-cases/${testCaseId}/requirements`) || path.endsWith('/requirements'))
        return Response.json([]);
      if (path.endsWith(`/test-cases/${testCaseId}`)) return Response.json(testCase);
      if (path.includes('/sprints') || path.includes('/runs')) return Response.json([]);
      return Response.json([]);
    });

    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/test-cases/:testCaseId" element={<TestCaseDetailPage />} />
      </Routes>,
      { initialEntries: [`/projects/${projectId}/test-cases/${testCaseId}`] },
    );

    await screen.findByText('1. Open');
    const second = screen.getAllByRole('button', { name: '↑' })[1]!;
    fireEvent.click(second);
    await waitFor(() => expect(sent).toEqual({ ids: [steps[1]!.id, steps[0]!.id] }));
  });

  it('shows a step request failure instead of an empty step list', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const path = typeof input === 'string' ? input : input instanceof Request ? input.url : input.toString();
      if (path.endsWith(`/test-cases/${testCaseId}/steps`))
        return Response.json({ error: { code: 'INTERNAL_ERROR', message: 'Step request failed' } }, { status: 500 });
      if (path.endsWith(`/test-cases/${testCaseId}/requirements`) || path.endsWith('/requirements'))
        return Response.json([]);
      if (path.endsWith(`/test-cases/${testCaseId}`)) return Response.json(testCase);
      return Response.json([]);
    });

    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/test-cases/:testCaseId" element={<TestCaseDetailPage />} />
      </Routes>,
      { initialEntries: [`/projects/${projectId}/test-cases/${testCaseId}`] },
    );

    expect(await screen.findByText('Step request failed', {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText('No steps')).not.toBeInTheDocument();
  });

  it('shows human-readable status instead of raw status', async () => {
    mockDetail();
    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/test-cases/:testCaseId" element={<TestCaseDetailPage />} />
      </Routes>,
      { initialEntries: [`/projects/${projectId}/test-cases/${testCaseId}`] },
    );

    expect(await screen.findByText('RIP-TC-001 · Not Run')).toBeInTheDocument();
  });

  it('preserves unsaved edits when test-case status data refetches', async () => {
    let serverTitle = 'Checkout';
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const path = typeof input === 'string' ? input : input instanceof Request ? input.url : input.toString();
      if (path.endsWith(`/test-cases/${testCaseId}/steps`)) return Response.json(steps);
      if (path.endsWith(`/test-cases/${testCaseId}/requirements`) || path.endsWith('/requirements'))
        return Response.json([]);
      if (path.endsWith(`/test-cases/${testCaseId}`)) return Response.json({ ...testCase, title: serverTitle });
      return Response.json([]);
    });

    const rendered = renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/test-cases/:testCaseId" element={<TestCaseDetailPage />} />
      </Routes>,
      { initialEntries: [`/projects/${projectId}/test-cases/${testCaseId}`] },
    );
    const title = await screen.findByDisplayValue('Checkout');
    fireEvent.change(title, { target: { value: 'Unsaved draft' } });
    serverTitle = 'Server changed';
    await act(async () => {
      await rendered.queryClient.refetchQueries({
        queryKey: [...projectKey(projectId), 'test-cases', testCaseId],
        exact: true,
      });
    });
    expect(screen.getByDisplayValue('Unsaved draft')).toBeInTheDocument();
  });
});
