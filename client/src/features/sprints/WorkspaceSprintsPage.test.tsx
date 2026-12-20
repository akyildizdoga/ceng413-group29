import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { deriveSprintProgress } from '@ripple/shared';
import { renderWithProviders } from '../../test/render';
import { WorkspaceSprintsPage } from './WorkspaceSprintsPage';
import { PROJECT_ID, makeSprint, mockApi, testQueryClient } from './testApi';

describe('WorkspaceSprintsPage', () => {
  it('disables sprint creation and sends no request when there is no valid project', async () => {
    const calls = mockApi([{ method: 'GET', path: '/api/v1/projects', body: [] }]);

    renderWithProviders(<WorkspaceSprintsPage />, { queryClient: testQueryClient() });

    expect(await screen.findByRole('form', { name: 'Create sprint' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Project for new sprint' })).toBeDisabled();
    const save = within(screen.getByRole('form', { name: 'Create sprint' })).getByRole('button', {
      name: 'Save sprint',
    });
    expect(save).toBeDisabled();
    fireEvent.click(save);
    expect(calls.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(0);
  });

  it('opens the sprint form, project-wide list and board directly in the workspace', async () => {
    const sprint = makeSprint({ name: 'Release planning' });
    mockApi([
      {
        method: 'GET',
        path: '/api/v1/projects',
        body: [
          {
            id: PROJECT_ID,
            key: 'RIP',
            name: 'Ripple project',
            description: '',
            archivedAt: null,
            createdAt: sprint.createdAt,
            updatedAt: sprint.updatedAt,
          },
        ],
      },
      { method: 'GET', path: `/api/v1/projects/${PROJECT_ID}/sprints`, body: [sprint] },
      {
        method: 'GET',
        path: `/api/v1/sprints/${sprint.id}/board`,
        body: { sprint, requirements: [], progress: deriveSprintProgress([]) },
      },
    ]);

    renderWithProviders(<WorkspaceSprintsPage />, { queryClient: testQueryClient() });

    expect(await screen.findByRole('form', { name: 'Create sprint' })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Project for new sprint' })).toHaveValue(PROJECT_ID),
    );
    const row = await screen.findByRole('row', { name: /Release planning/ });
    expect(within(row).getByText('Ripple project')).toBeInTheDocument();
    expect(within(row).getByText('RIP')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Release planning' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Sprint board columns' })).toBeInTheDocument();
  });
});
