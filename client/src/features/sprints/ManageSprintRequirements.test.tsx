import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { deriveSprintProgress } from '@ripple/shared';
import { renderWithProviders } from '../../test/render';
import { PROJECT_ID, SPRINT_ID, callsTo, makeRequirement, makeSprint, mockApi, testQueryClient } from './testApi';
import { ManageSprintRequirements } from './ManageSprintRequirements';
import { SprintStatusBoard } from './SprintBoardPage';
import { useSprintBoard } from './queries';
import type { Epic } from '@ripple/shared';

const epicOneId = '66666666-6666-4666-8666-666666666666';
const epicTwoId = '77777777-7777-4777-8777-777777777777';
const foreignProjectId = '88888888-8888-4888-8888-888888888888';
const sprintPath = `/api/v1/sprints/${SPRINT_ID}`;
const requirementsPath = `/api/v1/projects/${PROJECT_ID}/requirements`;
const membershipPath = `${sprintPath}/requirements`;
const boardPath = `${sprintPath}/board`;

function makeEpic(id: string, title: string, projectId = PROJECT_ID): Epic {
  return {
    id,
    projectId,
    key: `${title.replaceAll(' ', '').toUpperCase()}-EP-001`,
    title,
    description: '',
    priority: 'medium',
    position: 0,
    archivedAt: null,
    createdAt: '2026-12-19T10:00:00.000Z',
    updatedAt: '2026-12-19T10:00:00.000Z',
  };
}

function SprintManagementView() {
  const board = useSprintBoard(PROJECT_ID, SPRINT_ID);
  return (
    <>
      <ManageSprintRequirements projectId={PROJECT_ID} sprintId={SPRINT_ID} />
      <SprintStatusBoard query={board} />
    </>
  );
}

describe('ManageSprintRequirements', () => {
  it('filters project requirements, saves additions and removals, and refreshes board progress', async () => {
    const current = makeRequirement(1, { status: 'verified', epicId: epicOneId });
    const candidate = makeRequirement(2, { status: 'waiting', priority: 'high', epicId: epicTwoId });
    const foreign = makeRequirement(3, { projectId: foreignProjectId, epicId: epicTwoId });
    const secondCandidate = makeRequirement(4, { status: 'no_tests', priority: 'low', epicId: epicTwoId });
    let members = [current];
    const calls = mockApi([
      { method: 'GET', path: requirementsPath, body: [current, candidate, foreign, secondCandidate] },
      { method: 'GET', path: membershipPath, body: () => members },
      {
        method: 'GET',
        path: boardPath,
        body: () => ({
          sprint: makeSprint(),
          requirements: members,
          progress: deriveSprintProgress(members.map((requirement) => requirement.status)),
        }),
      },
      {
        method: 'GET',
        path: `/api/v1/projects/${PROJECT_ID}/epics?includeArchived=true`,
        body: [makeEpic(epicOneId, 'Account setup'), makeEpic(epicTwoId, 'Reporting')],
      },
      {
        method: 'DELETE',
        path: `${sprintPath}/requirements/${current.id}`,
        status: 204,
        body: () => {
          members = members.filter((requirement) => requirement.id !== current.id);
          return undefined;
        },
      },
      {
        method: 'PUT',
        path: `${sprintPath}/requirements/${candidate.id}`,
        status: 204,
        body: () => {
          members = [...members, candidate];
          return undefined;
        },
      },
      {
        method: 'PUT',
        path: `${sprintPath}/requirements/${secondCandidate.id}`,
        status: 204,
        body: () => {
          members = [...members, secondCandidate];
          return undefined;
        },
      },
    ]);

    renderWithProviders(<SprintManagementView />, { queryClient: testQueryClient() });
    const board = await screen.findByRole('region', { name: 'Sprint board columns' });
    expect(within(board).getByLabelText('Sprint progress summary')).toHaveTextContent(/100% verified\s*All verified/);

    fireEvent.click(screen.getByRole('button', { name: 'Manage Requirements' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage Requirements' });
    const currentCheckbox = await within(dialog).findByRole('checkbox', { name: `Select ${current.key}` });
    const candidateCheckbox = within(dialog).getByRole('checkbox', { name: `Select ${candidate.key}` });
    const secondCandidateCheckbox = within(dialog).getByRole('checkbox', { name: `Select ${secondCandidate.key}` });

    expect(currentCheckbox).toBeChecked();
    expect(candidateCheckbox).not.toBeChecked();
    expect(secondCandidateCheckbox).not.toBeChecked();
    expect(within(dialog).getByText('Account setup')).toBeInTheDocument();
    expect(within(dialog).getByText('high')).toBeInTheDocument();
    expect(within(dialog).getByText('Waiting for Tests')).toBeInTheDocument();
    expect(within(dialog).queryByText(foreign.key)).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Save Changes' })).toBeDisabled();

    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Filter requirements by epic' }), {
      target: { value: epicTwoId },
    });
    expect(within(dialog).queryByText(current.key)).not.toBeInTheDocument();
    const candidateRow = within(dialog).getByRole('row', { name: new RegExp(candidate.key) });
    expect(within(candidateRow).getByText('Reporting')).toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Search requirements' }), {
      target: { value: candidate.key },
    });
    expect(within(dialog).getByText(candidate.title)).toBeInTheDocument();

    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Filter requirements by epic' }), {
      target: { value: '' },
    });
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Search requirements' }), { target: { value: '' } });
    const candidateCheckboxAfterFilter = await within(dialog).findByRole('checkbox', {
      name: `Select ${candidate.key}`,
    });
    fireEvent.click(candidateCheckboxAfterFilter);
    await waitFor(() => expect(candidateCheckboxAfterFilter).toBeChecked());
    const currentCheckboxAfterFilter = await within(dialog).findByRole('checkbox', { name: `Select ${current.key}` });
    fireEvent.click(currentCheckboxAfterFilter);
    await waitFor(() => expect(currentCheckboxAfterFilter).not.toBeChecked());
    fireEvent.click(within(dialog).getByRole('checkbox', { name: `Select ${secondCandidate.key}` }));
    await waitFor(() =>
      expect(within(dialog).getByRole('checkbox', { name: `Select ${secondCandidate.key}` })).toBeChecked(),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save Changes' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Sprint requirements updated.');
    expect(callsTo(calls, 'DELETE', `${sprintPath}/requirements/${current.id}`)).toHaveLength(1);
    expect(callsTo(calls, 'PUT', `${sprintPath}/requirements/${candidate.id}`)).toHaveLength(1);
    expect(callsTo(calls, 'PUT', `${sprintPath}/requirements/${secondCandidate.id}`)).toHaveLength(1);
    await waitFor(() => {
      expect(within(board).getByRole('region', { name: 'Waiting for Tests requirements' })).toHaveTextContent(
        candidate.key,
      );
      expect(within(board).getByLabelText('Sprint progress summary')).toHaveTextContent(
        /0% verified\s*In progress\s*2 requirements/,
      );
      expect(within(board).getByRole('region', { name: 'No Tests requirements' })).toHaveTextContent(
        secondCandidate.key,
      );
    });
    expect(callsTo(calls, 'GET', boardPath).length).toBeGreaterThan(1);
  });
});
