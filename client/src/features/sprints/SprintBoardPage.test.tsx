import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { deriveSprintProgress, type RequirementWithStatus, type Sprint, type SprintState } from '@ripple/shared';
import { RunHistoryPanel } from '../runs/RunHistoryPanel';
import type * as RunHistoryModule from '../runs/RunHistoryPanel';
import { renderWithProviders } from '../../test/render';
import { invalidateProject } from '../../api/queryKeys';
import { SprintBoardPage } from './SprintBoardPage';
import {
  PROJECT_ID,
  SPRINT_ID,
  apiError,
  callsTo,
  makeRequirement,
  makeSprint,
  missingRoute,
  mockApi,
  testQueryClient,
  type Route as ApiRoute,
} from './testApi';

// The real panel still renders; the wrapper only records the props it receives.
vi.mock('../runs/RunHistoryPanel', async (importOriginal) => {
  const original = await importOriginal<typeof RunHistoryModule>();
  return { ...original, RunHistoryPanel: vi.fn(original.RunHistoryPanel) };
});

const sprintPath = `/api/v1/sprints/${SPRINT_ID}`;
const membersPath = `${sprintPath}/requirements`;
const boardPath = `${sprintPath}/board`;
const candidatesPath = `/api/v1/projects/${PROJECT_ID}/requirements`;

function renderPage() {
  return renderWithProviders(
    <Routes>
      <Route path="/projects/:projectId/sprints/:sprintId" element={<SprintBoardPage />} />
      <Route path="/projects/:projectId/sprints" element={<h1>Sprint list</h1>} />
    </Routes>,
    { initialEntries: [`/projects/${PROJECT_ID}/sprints/${SPRINT_ID}`], queryClient: testQueryClient() },
  );
}

/** Routes for a sprint page; `extra` routes win over these defaults. */
function api(
  sprint: Sprint | (() => Sprint),
  members: RequirementWithStatus[] | (() => RequirementWithStatus[]),
  extra: ApiRoute[] = [],
  candidates: ApiRoute = { method: 'GET', path: candidatesPath, body: [] },
) {
  return mockApi([
    { method: 'GET', path: sprintPath, body: sprint },
    { method: 'GET', path: membersPath, body: members },
    {
      method: 'GET',
      path: boardPath,
      body: () => {
        const currentSprint = typeof sprint === 'function' ? sprint() : sprint;
        const allMembers = typeof members === 'function' ? members() : members;
        const activeMembers = allMembers.filter((member) => !member.archivedAt);
        return {
          sprint: currentSprint,
          requirements: activeMembers,
          progress: deriveSprintProgress(activeMembers.map((member) => member.status)),
        };
      },
    },
    {
      method: 'GET',
      path: `/api/v1/projects/${PROJECT_ID}/epics?includeArchived=true`,
      body: [
        {
          id: makeRequirement(1).epicId,
          projectId: PROJECT_ID,
          key: 'RIP-EP-001',
          title: 'Sprint epic',
          description: '',
          priority: 'medium',
          position: 0,
          archivedAt: null,
          createdAt: '2026-12-19T10:00:00.000Z',
          updatedAt: '2026-12-19T10:00:00.000Z',
        },
      ],
    },
    // Stream D's RunHistoryPanel on this page loads the sprint's runs (FR-24).
    { method: 'GET', path: `${sprintPath}/runs`, body: [] },
    candidates,
    ...extra,
  ]);
}

async function loaded() {
  return screen.findByRole('region', { name: 'Sprint summary' });
}

describe('SprintBoardPage', () => {
  it.each<[SprintState, string[], string[]]>([
    ['planned', ['Edit', 'Delete', 'Start sprint'], ['Complete sprint']],
    ['active', ['Edit', 'Complete sprint'], ['Delete', 'Start sprint']],
    ['completed', [], ['Edit', 'Delete', 'Start sprint', 'Complete sprint']],
  ])('a %s sprint offers %j', async (state, shown, hidden) => {
    api(makeSprint({ state }), [makeRequirement(1)]);
    renderPage();
    await loaded();

    for (const name of shown) expect(screen.getByRole('button', { name })).toBeInTheDocument();
    for (const name of hidden) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    const removable = screen.queryByRole('button', { name: 'Remove RIP-REQ-001' });
    const manageButton = screen.queryByRole('button', { name: 'Manage Requirements' });
    if (state === 'completed') {
      expect(removable).not.toBeInTheDocument();
      expect(manageButton).not.toBeInTheDocument();
      expect(screen.getByText('This sprint is completed and can no longer be changed.')).toBeInTheDocument();
    } else {
      expect(removable).toBeInTheDocument();
      expect(manageButton).toBeInTheDocument();
    }
  });

  it('shows the sprint requirements with the status reported by the server', async () => {
    api(makeSprint(), [
      makeRequirement(1, { status: 'verified' }),
      makeRequirement(2, { status: 'failed', archivedAt: '2026-12-19T11:00:00.000Z' }),
    ]);
    renderPage();

    const list = await screen.findByRole('list', { name: 'Sprint requirements' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('RIP-REQ-001 · Requirement 1');
    expect(rows[0]).toHaveTextContent('Verified');
    expect(rows[1]).toHaveTextContent('Failed');
    expect(rows[1]).toHaveTextContent('(archived)');
    expect(within(rows[0]!).getByRole('link')).toHaveAttribute(
      'href',
      `/projects/${PROJECT_ID}/requirements/${makeRequirement(1).id}`,
    );
  });

  it('shows compact verified percentage and health with the four status columns, excluding archived members', async () => {
    api(makeSprint({ state: 'active' }), [
      makeRequirement(1, { status: 'no_tests' }),
      makeRequirement(2, { status: 'waiting' }),
      makeRequirement(3, { status: 'failed' }),
      makeRequirement(4, { status: 'verified' }),
      makeRequirement(5, { status: 'failed', archivedAt: '2026-12-19T11:00:00.000Z' }),
    ]);
    renderPage();

    const board = await screen.findByRole('region', { name: 'Sprint board columns' });
    expect(within(board).getByLabelText('Sprint progress summary')).toHaveTextContent(
      /25% verified\s*At risk\s*4 requirements/,
    );
    expect(within(board).getByRole('region', { name: 'No Tests requirements' })).toHaveTextContent('RIP-REQ-001');
    expect(within(board).getByRole('region', { name: 'Waiting for Tests requirements' })).toHaveTextContent(
      'RIP-REQ-002',
    );
    expect(within(board).getByRole('region', { name: 'Failed requirements' })).toHaveTextContent('RIP-REQ-003');
    expect(within(board).getByRole('region', { name: 'Verified requirements' })).toHaveTextContent('RIP-REQ-004');
    expect(within(board).queryByText('RIP-REQ-005')).not.toBeInTheDocument();
    expect(within(board).getByRole('link', { name: /RIP-REQ-004.*Requirement 4/ })).toHaveAttribute(
      'href',
      `/projects/${PROJECT_ID}/requirements/${makeRequirement(4).id}`,
    );
    expect(screen.getByRole('list', { name: 'Sprint requirements' })).toHaveTextContent('(archived)');
  });

  it('refreshes the live board after requirement status changes and project queries are invalidated', async () => {
    let members = [makeRequirement(1, { status: 'waiting' })];
    const calls = api(makeSprint({ state: 'active' }), () => members);
    const rendered = renderPage();

    const board = await screen.findByRole('region', { name: 'Sprint board columns' });
    expect(within(board).getByRole('region', { name: 'Waiting for Tests requirements' })).toHaveTextContent(
      'RIP-REQ-001',
    );
    expect(within(board).getByLabelText('Sprint progress summary')).toHaveTextContent(/0% verified\s*In progress/);

    members = [makeRequirement(1, { status: 'verified' })];
    await act(async () => invalidateProject(rendered.queryClient, PROJECT_ID));

    expect(within(board).getByRole('region', { name: 'Verified requirements' })).toHaveTextContent('RIP-REQ-001');
    expect(within(board).getByLabelText('Sprint progress summary')).toHaveTextContent(/100% verified\s*All verified/);
    expect(callsTo(calls, 'GET', boardPath).length).toBeGreaterThan(1);
  });

  it('keeps the empty status columns when a sprint has no requirements', async () => {
    api(makeSprint(), []);
    renderPage();

    const board = await screen.findByRole('region', { name: 'Sprint board columns' });
    expect(within(board).queryByText('No active requirements')).not.toBeInTheDocument();
    expect(within(board).getByRole('region', { name: 'Waiting for Tests requirements' })).toHaveTextContent(
      'No requirements',
    );
    expect(within(board).getByRole('region', { name: 'Failed requirements' })).toHaveTextContent('No requirements');
    expect(within(board).getByRole('region', { name: 'Verified requirements' })).toHaveTextContent('No requirements');
  });

  it('keeps passing the sprint to the run history panel (stream D interface)', async () => {
    api(makeSprint(), []);
    renderPage();
    await loaded();
    expect(screen.getByRole('heading', { name: 'Run history' })).toBeInTheDocument();
    const props = vi.mocked(RunHistoryPanel).mock.lastCall?.[0];
    expect(props).toEqual({ projectId: PROJECT_ID, sprintId: SPRINT_ID });
  });

  it('shows the error when the sprint cannot be loaded', async () => {
    mockApi([{ method: 'GET', path: sprintPath, status: 404, body: apiError('NOT_FOUND', 'Sprint not found') }]);
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Sprint not found');
  });

  it('starts a planned sprint', async () => {
    let sprint = makeSprint();
    const calls = api(
      () => sprint,
      [],
      [
        {
          method: 'POST',
          path: `${sprintPath}/start`,
          body: () => {
            sprint = makeSprint({ state: 'active', startedAt: '2026-12-19T12:00:00.000Z' });
            return sprint;
          },
        },
      ],
    );
    renderPage();
    await loaded();

    fireEvent.click(screen.getByRole('button', { name: 'Start sprint' }));
    expect(await screen.findByRole('button', { name: 'Complete sprint' })).toBeInTheDocument();
    expect(callsTo(calls, 'POST', `${sprintPath}/start`)).toHaveLength(1);
  });

  it('shows why a sprint cannot start (another sprint is Active, E13)', async () => {
    api(
      makeSprint(),
      [],
      [
        {
          method: 'POST',
          path: `${sprintPath}/start`,
          status: 409,
          body: apiError('CONFLICT', 'Sprint "Sprint 0" is already active in this project'),
        },
      ],
    );
    renderPage();
    await loaded();

    fireEvent.click(screen.getByRole('button', { name: 'Start sprint' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sprint "Sprint 0" is already active in this project');
    expect(screen.getByRole('button', { name: 'Start sprint' })).toBeInTheDocument();
  });

  it('warns with the current statuses before completing, then completes (E14)', async () => {
    let sprint = makeSprint({ state: 'active' });
    // The first load says every requirement is verified; the fresh check when Complete is clicked does not.
    let membersCalls = 0;
    const calls = api(
      () => sprint,
      () => {
        membersCalls += 1;
        return membersCalls === 1
          ? [makeRequirement(1, { status: 'verified' }), makeRequirement(2, { status: 'verified' })]
          : [makeRequirement(1, { status: 'verified' }), makeRequirement(2, { status: 'failed' })];
      },
      [
        {
          method: 'POST',
          path: `${sprintPath}/complete`,
          body: () => {
            sprint = makeSprint({ state: 'completed', completedAt: '2026-12-19T12:00:00.000Z' });
            return sprint;
          },
        },
      ],
    );
    renderPage();
    await loaded();
    await screen.findByRole('list', { name: 'Sprint requirements' });

    fireEvent.click(screen.getByRole('button', { name: 'Complete sprint' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Complete this sprint?' });
    await waitFor(() => expect(dialog).toHaveTextContent('1 of 2 requirements is not verified.'));

    fireEvent.click(within(dialog).getByRole('button', { name: 'Complete sprint' }));
    expect(await screen.findByText('This sprint is completed and can no longer be changed.')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(callsTo(calls, 'POST', `${sprintPath}/complete`)).toHaveLength(1);
  });

  it('does not claim every requirement is verified when the statuses cannot be loaded', async () => {
    api(
      makeSprint({ state: 'active' }),
      [],
      [{ method: 'GET', path: membersPath, status: 500, body: apiError('INTERNAL_ERROR', 'Internal server error') }],
    );
    renderPage();
    await loaded();
    expect(await screen.findByText('Internal server error')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Complete sprint' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Complete this sprint?' });
    await waitFor(() =>
      expect(dialog).toHaveTextContent(
        'The current requirement statuses could not be loaded, so some requirements may not be verified.',
      ),
    );
    expect(dialog).not.toHaveTextContent('are verified');
  });

  it('cancelling the completion sends nothing', async () => {
    const calls = api(makeSprint({ state: 'active' }), []);
    renderPage();
    await loaded();

    fireEvent.click(screen.getByRole('button', { name: 'Complete sprint' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(callsTo(calls, 'POST', `${sprintPath}/complete`)).toHaveLength(0);
  });

  it('deletes a planned sprint after confirmation and returns to the sprint list', async () => {
    const calls = api(makeSprint(), [], [{ method: 'DELETE', path: sprintPath, status: 204 }]);
    renderPage();
    await loaded();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete sprint "Sprint 1"?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete sprint' }));

    expect(await screen.findByRole('heading', { name: 'Sprint list' })).toBeInTheDocument();
    expect(callsTo(calls, 'DELETE', sprintPath)).toHaveLength(1);
  });

  it('shows why a sprint with test runs cannot be deleted', async () => {
    api(
      makeSprint(),
      [],
      [
        {
          method: 'DELETE',
          path: sprintPath,
          status: 409,
          body: apiError('CONFLICT', 'Sprint has test runs and cannot be deleted'),
        },
      ],
    );
    renderPage();
    await loaded();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete sprint' }));

    expect(await screen.findByText('Sprint has test runs and cannot be deleted')).toBeInTheDocument();
  });

  it('edits an active sprint', async () => {
    let sprint = makeSprint({ state: 'active' });
    const calls = api(
      () => sprint,
      [],
      [
        {
          method: 'PATCH',
          path: sprintPath,
          body: () => {
            sprint = makeSprint({ state: 'active', name: 'Sprint 1b' });
            return sprint;
          },
        },
      ],
    );
    renderPage();
    await loaded();

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const form = screen.getByRole('form', { name: 'Edit sprint' });
    expect(within(form).getByLabelText('Sprint name')).toHaveValue('Sprint 1');
    fireEvent.change(within(form).getByLabelText('Sprint name'), { target: { value: 'Sprint 1b' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('heading', { name: 'Sprint 1b' })).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Edit sprint' })).not.toBeInTheDocument();
    const [, init] = callsTo(calls, 'PATCH', sprintPath)[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toMatchObject({ name: 'Sprint 1b' });
  });

  it('removes a requirement from the sprint', async () => {
    let members = [makeRequirement(1), makeRequirement(2)];
    const removePath = `${membersPath}/${makeRequirement(1).id}`;
    const calls = api(makeSprint({ state: 'active' }), () => members, [
      {
        method: 'DELETE',
        path: removePath,
        status: 204,
        body: () => {
          members = [makeRequirement(2)];
          return undefined;
        },
      },
    ]);
    renderPage();
    await screen.findByRole('list', { name: 'Sprint requirements' });

    fireEvent.click(screen.getByRole('button', { name: 'Remove RIP-REQ-001' }));
    await waitFor(() => expect(screen.queryByText('RIP-REQ-001 · Requirement 1')).not.toBeInTheDocument());
    expect(callsTo(calls, 'DELETE', removePath)).toHaveLength(1);
  });

  describe('manage requirements', () => {
    it('preselects sprint members, excludes archived requirements and adds a selected requirement', async () => {
      let members = [makeRequirement(1)];
      const addPath = `${membersPath}/${makeRequirement(2).id}`;
      const calls = api(
        makeSprint(),
        () => members,
        [
          {
            method: 'PUT',
            path: addPath,
            status: 204,
            body: () => {
              members = [makeRequirement(1), makeRequirement(2)];
              return undefined;
            },
          },
        ],
        {
          method: 'GET',
          path: candidatesPath,
          body: [
            makeRequirement(1),
            makeRequirement(2),
            makeRequirement(3, { archivedAt: '2026-12-19T11:00:00.000Z' }),
          ],
        },
      );
      renderPage();
      await loaded();

      fireEvent.click(screen.getByRole('button', { name: 'Manage Requirements' }));
      const dialog = await screen.findByRole('dialog', { name: 'Manage Requirements' });
      expect(await within(dialog).findByRole('checkbox', { name: 'Select RIP-REQ-001' })).toBeChecked();
      expect(within(dialog).queryByRole('checkbox', { name: 'Select RIP-REQ-003' })).not.toBeInTheDocument();
      fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Select RIP-REQ-002' }));
      await waitFor(() => expect(within(dialog).getByRole('checkbox', { name: 'Select RIP-REQ-002' })).toBeChecked());
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save Changes' }));

      expect(await screen.findByText('RIP-REQ-002 · Requirement 2', { selector: 'a' })).toBeInTheDocument();
      expect(callsTo(calls, 'PUT', addPath)).toHaveLength(1);
    });

    it('shows the server message when the requirement is in another open sprint (E12)', async () => {
      const addPath = `${membersPath}/${makeRequirement(2).id}`;
      api(
        makeSprint(),
        [],
        [
          {
            method: 'PUT',
            path: addPath,
            status: 409,
            body: apiError('CONFLICT', 'Requirement is already in sprint "Sprint 2"'),
          },
        ],
        { method: 'GET', path: candidatesPath, body: [makeRequirement(2)] },
      );
      renderPage();
      await loaded();

      fireEvent.click(screen.getByRole('button', { name: 'Manage Requirements' }));
      const dialog = await screen.findByRole('dialog', { name: 'Manage Requirements' });
      fireEvent.click(await within(dialog).findByRole('checkbox', { name: 'Select RIP-REQ-002' }));
      await waitFor(() => expect(within(dialog).getByRole('checkbox', { name: 'Select RIP-REQ-002' })).toBeChecked());
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save Changes' }));

      expect(await within(dialog).findByRole('alert')).toHaveTextContent('Requirement is already in sprint "Sprint 2"');
    });

    it('shows requirement loading errors in the manager while the board remains usable', async () => {
      let sprint = makeSprint();
      const calls = api(
        () => sprint,
        [makeRequirement(1, { status: 'waiting' })],
        [
          {
            method: 'POST',
            path: `${sprintPath}/start`,
            body: () => {
              sprint = makeSprint({ state: 'active' });
              return sprint;
            },
          },
        ],
        { method: 'GET', path: candidatesPath, ...missingRoute('GET', candidatesPath) },
      );
      renderPage();
      await loaded();

      fireEvent.click(screen.getByRole('button', { name: 'Manage Requirements' }));
      const dialog = await screen.findByRole('dialog', { name: 'Manage Requirements' });
      expect(await within(dialog).findByRole('alert')).toHaveTextContent('No API route for GET');
      expect(callsTo(calls, 'GET', candidatesPath)).toHaveLength(1);

      // The rest of the page still works.
      expect(screen.getByText('RIP-REQ-001 · Requirement 1')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Start sprint' }));
      expect(await screen.findByRole('button', { name: 'Complete sprint' })).toBeInTheDocument();
    });

    it.each([
      ['a missing project', 404, apiError('NOT_FOUND', 'Project not found'), 'Project not found'],
      ['a server error', 500, apiError('INTERNAL_ERROR', 'Internal server error'), 'Internal server error'],
    ])('still shows other errors of the requirement list (%s)', async (_case, status, body, message) => {
      api(makeSprint(), [], [], { method: 'GET', path: candidatesPath, status, body });
      renderPage();
      await loaded();
      fireEvent.click(screen.getByRole('button', { name: 'Manage Requirements' }));
      const dialog = await screen.findByRole('dialog', { name: 'Manage Requirements' });

      // Other failures are retried once (about a second) before the error shows.
      expect(await within(dialog).findByRole('alert', {}, { timeout: 4000 })).toHaveTextContent(message);
    });
  });
});
