import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../../api/queryClient';
import { projectKey } from '../../api/queryKeys';
import { renderWithProviders } from '../../test/render';
import type { TestRunDetail } from '@ripple/shared';
import { testCaseRunsKey } from './queries';
import { RunPage } from './RunPage';
import {
  PROJECT_ID,
  RUN_ID,
  TEST_CASE_ID,
  callsTo,
  listed,
  makeRun,
  makeStep,
  mockApi,
  type Route as ApiRoute,
} from './testApi';

const RUN_PATH = `/api/v1/runs/${RUN_ID}`;
const LIST_PATH = `/api/v1/test-cases/${TEST_CASE_ID}/runs`;
const OTHER_RUN_ID = '44444444-4444-4444-8444-444444444444';
const FINISHED = '2026-12-19T10:05:00.000Z';

function renderRunPage(routes: ApiRoute[]) {
  const fetchSpy = mockApi(routes);
  const queryClient = createQueryClient();
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
  renderWithProviders(
    <Routes>
      <Route path="/projects/:projectId/runs/:runId" element={<RunPage />} />
    </Routes>,
    { queryClient, initialEntries: [`/projects/${PROJECT_ID}/runs/${RUN_ID}`] },
  );
  return { fetchSpy, invalidate, queryClient };
}

/** A small fake server: GETs return the current run; each write answers with `next`, which becomes current. */
function server(
  initial: TestRunDetail,
  writes: { method: string; path: string; next: TestRunDetail }[] = [],
): ApiRoute[] {
  let current = initial;
  return [
    { method: 'GET', path: RUN_PATH, body: () => current },
    { method: 'GET', path: LIST_PATH, body: () => [listed(current)] },
    ...writes.map((write) => ({ method: write.method, path: write.path, body: () => (current = write.next) })),
  ];
}

const step = (position: number) => screen.getByRole('listitem', { name: `Step ${position}` });

describe('RunPage', () => {
  it('shows the step copies in order with the live outcome', async () => {
    const run = makeRun();
    renderRunPage([
      { method: 'GET', path: RUN_PATH, body: run },
      { method: 'GET', path: LIST_PATH, body: [listed(run)] },
    ]);

    expect(await screen.findByText('1. Action 1')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((li) => li.getAttribute('aria-label'))).toEqual(['Step 1', 'Step 2']);
    expect(within(step(2)).getByText('Expected: Expected 2')).toBeInTheDocument();
    expect(screen.getByText('In progress')).toBeInTheDocument();
  });

  it('records a passed step, then refreshes the project data', async () => {
    const next = makeRun({ steps: [makeStep(1, recorded('passed')), makeStep(2)] });
    const { fetchSpy, invalidate } = renderRunPage(
      server(makeRun(), [{ method: 'PUT', path: `${RUN_PATH}/steps/1`, next }]),
    );
    await screen.findByText('1. Action 1');
    const getsBefore = callsTo(fetchSpy, 'GET', RUN_PATH).length;

    fireEvent.click(within(step(1)).getByRole('button', { name: 'Pass' }));

    expect(await within(step(1)).findByText('Passed')).toBeInTheDocument();
    expect(callsTo(fetchSpy, 'PUT', `${RUN_PATH}/steps/1`)).toEqual([
      { outcome: 'passed', actualResult: '', comment: '', recordedBy: 'Tester' },
    ]);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: projectKey(PROJECT_ID) });
    await waitFor(() => expect(callsTo(fetchSpy, 'GET', RUN_PATH).length).toBeGreaterThan(getsBefore));
  });

  it('a failed step needs the actual result (E16): nothing is sent without it', async () => {
    const next = makeRun({ outcome: 'failed', steps: [makeStep(1), makeStep(2, recorded('failed'))] });
    const { fetchSpy } = renderRunPage(server(makeRun(), [{ method: 'PUT', path: `${RUN_PATH}/steps/2`, next }]));
    await screen.findByText('2. Action 2');

    fireEvent.click(within(step(2)).getByRole('button', { name: 'Fail' }));
    expect(within(step(2)).getByText('Describe the actual result before failing this step.')).toBeInTheDocument();
    expect(callsTo(fetchSpy, 'PUT', `${RUN_PATH}/steps/2`)).toEqual([]);

    fireEvent.change(within(step(2)).getByLabelText('Actual result'), { target: { value: 'Error 500' } });
    fireEvent.change(within(step(2)).getByLabelText('Comment'), { target: { value: 'twice' } });
    fireEvent.click(within(step(2)).getByRole('button', { name: 'Fail' }));

    expect(await within(step(2)).findByText('Failed')).toBeInTheDocument();
    expect(callsTo(fetchSpy, 'PUT', `${RUN_PATH}/steps/2`)).toEqual([
      { outcome: 'failed', actualResult: 'Error 500', comment: 'twice', recordedBy: 'Tester' },
    ]);
  });

  it('Complete is disabled while a step is not recorded (Q19)', async () => {
    const partly = makeRun({ steps: [makeStep(1, recorded('passed')), makeStep(2)] });
    renderRunPage([
      { method: 'GET', path: RUN_PATH, body: partly },
      { method: 'GET', path: LIST_PATH, body: [listed(partly)] },
    ]);
    expect(await screen.findByRole('button', { name: 'Complete run' })).toBeDisabled();
    expect(screen.getByText('1 step(s) not recorded yet.')).toBeInTheDocument();
  });

  it('Complete finishes a fully recorded run, which then becomes read-only', async () => {
    const all = makeRun({ steps: [makeStep(1, recorded('passed')), makeStep(2, recorded('passed'))] });
    const completed = { ...all, state: 'completed' as const, outcome: 'passed' as const, finishedAt: FINISHED };
    const { fetchSpy } = renderRunPage(
      server(all, [{ method: 'POST', path: `${RUN_PATH}/complete`, next: completed }]),
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Complete run' }));

    expect(await screen.findByText(/This run was completed on .* and is read-only/)).toBeInTheDocument();
    expect(callsTo(fetchSpy, 'POST', `${RUN_PATH}/complete`)).toHaveLength(1);
    expect(screen.getAllByText('Passed')).toHaveLength(3); // the run and both steps
    expect(screen.queryByRole('button', { name: 'Pass' })).not.toBeInTheDocument();
  });

  it.each([
    { confirmed: true, calls: 1 },
    { confirmed: false, calls: 0 },
  ])('Abort asks first (confirmed: $confirmed)', async ({ confirmed, calls }) => {
    vi.spyOn(window, 'confirm').mockReturnValue(confirmed);
    const run = makeRun();
    const aborted = { ...run, state: 'aborted' as const, outcome: 'aborted' as const, finishedAt: FINISHED };
    const { fetchSpy } = renderRunPage(server(run, [{ method: 'POST', path: `${RUN_PATH}/abort`, next: aborted }]));

    fireEvent.click(await screen.findByRole('button', { name: 'Abort run' }));

    if (confirmed) expect(await screen.findByText('Aborted')).toBeInTheDocument();
    expect(callsTo(fetchSpy, 'POST', `${RUN_PATH}/abort`)).toHaveLength(calls);
  });

  it('a finished run is read-only and is not polled for other runs', async () => {
    const run = makeRun({
      state: 'completed',
      outcome: 'failed',
      finishedAt: FINISHED,
      steps: [makeStep(1, recorded('passed')), makeStep(2, { ...recorded('failed'), comment: 'Seen twice' })],
    });
    const { fetchSpy } = renderRunPage([{ method: 'GET', path: RUN_PATH, body: run }]);

    expect(await screen.findByText(/is read-only/)).toBeInTheDocument();
    expect(within(step(2)).getByText('Actual result: Error 500')).toBeInTheDocument();
    expect(within(step(2)).getByText('Comment: Seen twice')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Recorded by')).not.toBeInTheDocument();
    expect(callsTo(fetchSpy, 'GET', LIST_PATH)).toEqual([]);
  });

  it('warns when another run of the same test is in progress (E15)', async () => {
    const run = makeRun();
    const other = { ...listed(run), id: OTHER_RUN_ID, executedBy: 'Second tester' };
    renderRunPage([
      { method: 'GET', path: RUN_PATH, body: run },
      { method: 'GET', path: LIST_PATH, body: [other, listed(run)] },
    ]);
    expect(
      await screen.findByText(/Another run of this test case is in progress .* by Second tester/),
    ).toBeInTheDocument();
  });

  it('no warning when this is the only run in progress', async () => {
    const run = makeRun();
    const { queryClient } = renderRunPage(server(run));
    // Wait until the list is loaded and rendered, so a wrong warning would already show.
    await waitFor(() => expect(queryClient.getQueryData(testCaseRunsKey(PROJECT_ID, TEST_CASE_ID))).toBeDefined());
    await screen.findByText('1. Action 1');
    expect(screen.queryByText(/Another run/)).not.toBeInTheDocument();
  });

  it('shows the server message when a write is refused', async () => {
    const run = makeRun();
    renderRunPage([
      { method: 'GET', path: RUN_PATH, body: run },
      { method: 'GET', path: LIST_PATH, body: [listed(run)] },
      {
        method: 'PUT',
        path: `${RUN_PATH}/steps/1`,
        status: 422,
        body: { error: { code: 'RULE_VIOLATION', message: 'Run is completed: a finished run cannot be changed' } },
      },
    ]);
    fireEvent.click(
      within(await screen.findByRole('listitem', { name: 'Step 1' })).getByRole('button', { name: 'Pass' }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('Run is completed: a finished run cannot be changed');
  });
});

function recorded(outcome: 'passed' | 'failed') {
  return {
    outcome,
    actualResult: outcome === 'failed' ? 'Error 500' : '',
    recordedBy: 'Tester',
    recordedAt: '2026-12-19T10:01:00.000Z',
  };
}
