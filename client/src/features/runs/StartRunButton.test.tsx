import { fireEvent, screen } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../../api/queryClient';
import { projectKey } from '../../api/queryKeys';
import { renderWithProviders } from '../../test/render';
import { StartRunButton } from './StartRunButton';
import { PROJECT_ID, TEST_CASE_ID, callsTo, makeRun, mockApi, type Route as ApiRoute } from './testApi';

const START_PATH = `/api/v1/test-cases/${TEST_CASE_ID}/runs`;
const SPRINTS_PATH = `/api/v1/projects/${PROJECT_ID}/sprints`;
const SPRINT_ID = '55555555-5555-4555-8555-555555555555';

const sprint = (state: 'planned' | 'active') => ({
  id: SPRINT_ID,
  projectId: PROJECT_ID,
  name: 'Sprint 3',
  goal: '',
  startDate: '2026-12-14',
  endDate: '2026-12-21',
  state,
  startedAt: null,
  completedAt: null,
  createdAt: '2026-12-14T09:00:00.000Z',
  updatedAt: '2026-12-14T09:00:00.000Z',
});

function renderButton(routes: ApiRoute[], stepCount = 2) {
  const fetchSpy = mockApi(routes);
  const queryClient = createQueryClient();
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  renderWithProviders(
    <Routes>
      <Route
        path="/tc"
        element={<StartRunButton projectId={PROJECT_ID} testCaseId={TEST_CASE_ID} stepCount={stepCount} />}
      />
      <Route path="/projects/:projectId/runs/:runId" element={<p>Run page</p>} />
    </Routes>,
    { queryClient, initialEntries: ['/tc'] },
  );
  return { fetchSpy, invalidate };
}

async function openAndFill(name: string) {
  fireEvent.click(screen.getByRole('button', { name: 'Start run' }));
  fireEvent.change(await screen.findByLabelText('Executed by'), { target: { value: name } });
}

describe('StartRunButton', () => {
  it('is disabled with a hint when the test case has no steps (E2)', () => {
    renderButton([], 0);
    expect(screen.getByRole('button', { name: 'Start run' })).toBeDisabled();
    expect(screen.getByText('Add at least one step to run this test.')).toBeInTheDocument();
  });

  it('starts a run, refreshes the project and opens the run page', async () => {
    const { fetchSpy, invalidate } = renderButton([
      { method: 'GET', path: SPRINTS_PATH, body: [sprint('planned')] },
      { method: 'POST', path: START_PATH, status: 201, body: makeRun() },
    ]);
    await openAndFill('  QA Tester ');
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'smoke' } });
    expect(screen.queryByLabelText('Sprint')).not.toBeInTheDocument(); // no Active sprint

    fireEvent.click(screen.getByRole('button', { name: 'Start' }));

    expect(await screen.findByText('Run page')).toBeInTheDocument();
    expect(callsTo(fetchSpy, 'POST', START_PATH)).toEqual([{ executedBy: 'QA Tester', notes: 'smoke' }]);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: projectKey(PROJECT_ID) });
  });

  it('offers the Active sprint and sends it when chosen (Q7)', async () => {
    const { fetchSpy } = renderButton([
      { method: 'GET', path: SPRINTS_PATH, body: [sprint('active')] },
      { method: 'POST', path: START_PATH, status: 201, body: { ...makeRun(), sprintId: SPRINT_ID } },
    ]);
    await openAndFill('QA Tester');
    fireEvent.change(await screen.findByLabelText('Sprint'), { target: { value: SPRINT_ID } });
    expect(screen.getByRole('option', { name: 'Sprint 3 (Active)' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Start' }));

    expect(await screen.findByText('Run page')).toBeInTheDocument();
    expect(callsTo(fetchSpy, 'POST', START_PATH)).toEqual([
      { executedBy: 'QA Tester', notes: '', sprintId: SPRINT_ID },
    ]);
  });

  it('cannot start without a name, and shows the server message when the start is refused', async () => {
    renderButton([
      { method: 'GET', path: SPRINTS_PATH, body: [] },
      {
        method: 'POST',
        path: START_PATH,
        status: 422,
        body: { error: { code: 'RULE_VIOLATION', message: 'Test case is archived: unarchive it before running it' } },
      },
    ]);
    await openAndFill('   ');
    expect(screen.getByRole('button', { name: 'Start' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Executed by'), { target: { value: 'QA Tester' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Test case is archived');
    expect(screen.queryByText('Run page')).not.toBeInTheDocument();
  });
});
