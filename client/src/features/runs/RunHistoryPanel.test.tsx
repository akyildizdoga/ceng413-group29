import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { formatDateTime } from '../../components/ui/formatDateTime';
import { renderWithProviders } from '../../test/render';
import { RunHistoryPanel, type RunHistoryPanelProps } from './RunHistoryPanel';
import { PROJECT_ID, TEST_CASE_ID, callsTo, listed, makeRun, mockApi } from './testApi';

const REQUIREMENT_ID = '66666666-6666-4666-8666-666666666666';
const SPRINT_ID = '55555555-5555-4555-8555-555555555555';
const UNKNOWN_SPRINT_ID = '77777777-7777-4777-8777-777777777777';
const SPRINTS_PATH = `/api/v1/projects/${PROJECT_ID}/sprints`;

const RUN_A = '88888888-8888-4888-8888-888888888881';
const RUN_B = '88888888-8888-4888-8888-888888888882';
const RUN_C = '88888888-8888-4888-8888-888888888883';

// Newest first, as the server sends them.
const runs = [
  listed(makeRun({ id: RUN_A, startedAt: '2026-12-19T12:00:00.000Z', executedBy: 'Ann', sprintId: SPRINT_ID })),
  listed(makeRun({ id: RUN_B, startedAt: '2026-12-19T11:00:00.000Z', executedBy: 'Bob', outcome: 'failed' })),
  listed(
    makeRun({
      id: RUN_C,
      startedAt: '2026-12-19T10:00:00.000Z',
      state: 'aborted',
      outcome: 'aborted',
      sprintId: UNKNOWN_SPRINT_ID,
      finishedAt: '2026-12-19T10:30:00.000Z',
    }),
  ),
];

const sprintList = [
  {
    id: SPRINT_ID,
    projectId: PROJECT_ID,
    name: 'Sprint 3',
    goal: '',
    startDate: '2026-12-14',
    endDate: '2026-12-21',
    state: 'active',
    startedAt: '2026-12-14T09:00:00.000Z',
    completedAt: null,
    createdAt: '2026-12-14T09:00:00.000Z',
    updatedAt: '2026-12-14T09:00:00.000Z',
  },
];

function renderPanel(props: RunHistoryPanelProps, path: string, body: unknown) {
  const fetchSpy = mockApi([
    { method: 'GET', path, body },
    { method: 'GET', path: SPRINTS_PATH, body: sprintList },
  ]);
  renderWithProviders(<RunHistoryPanel {...props} />);
  return fetchSpy;
}

const rowTexts = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    );

describe('RunHistoryPanel', () => {
  it("lists a test case's runs: when (link to the run), outcome, who and the sprint name ('—' if none)", async () => {
    renderPanel({ projectId: PROJECT_ID, testCaseId: TEST_CASE_ID }, `/api/v1/test-cases/${TEST_CASE_ID}/runs`, runs);

    expect(await screen.findByText('Sprint 3')).toBeInTheDocument();
    expect(rowTexts()).toEqual([
      [formatDateTime(runs[0]!.startedAt), 'In progress', 'Ann', 'Sprint 3'],
      [formatDateTime(runs[1]!.startedAt), 'Failed', 'Bob', '—'], // no sprint
      [formatDateTime(runs[2]!.startedAt), 'Aborted', 'Tester', '—'], // sprint not in the list
    ]);
    expect(screen.getByRole('link', { name: formatDateTime(runs[1]!.startedAt) })).toHaveAttribute(
      'href',
      `/projects/${PROJECT_ID}/runs/${RUN_B}`,
    );
  });

  it("reads a requirement's history from its own endpoint", async () => {
    renderPanel(
      { projectId: PROJECT_ID, requirementId: REQUIREMENT_ID },
      `/api/v1/requirements/${REQUIREMENT_ID}/runs`,
      [runs[1]],
    );
    expect(await screen.findByText('Bob')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Sprint' })).toBeInTheDocument();
  });

  it("hides the sprint column on a sprint's own history and does not load the sprint list", async () => {
    const fetchSpy = renderPanel({ projectId: PROJECT_ID, sprintId: SPRINT_ID }, `/api/v1/sprints/${SPRINT_ID}/runs`, [
      runs[0],
    ]);

    expect(await screen.findByText('Ann')).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: 'Sprint' })).not.toBeInTheDocument();
    expect(rowTexts()).toEqual([[formatDateTime(runs[0]!.startedAt), 'In progress', 'Ann']]);
    expect(callsTo(fetchSpy, 'GET', SPRINTS_PATH)).toEqual([]);
  });

  it('shows an empty state when there are no runs', async () => {
    const fetchSpy = renderPanel(
      { projectId: PROJECT_ID, testCaseId: TEST_CASE_ID },
      `/api/v1/test-cases/${TEST_CASE_ID}/runs`,
      [],
    );
    expect(await screen.findByText('No runs yet')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(callsTo(fetchSpy, 'GET', SPRINTS_PATH)).toEqual([]);
  });
});
