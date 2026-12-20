import { fireEvent, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { WorkspaceRequirementsPage } from './WorkspaceRequirementsPage';
import { renderWithProviders } from '../../test/render';

const projectId = '0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f';
const sprintId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const requirementId = '9e8a17b2-2f0a-4e5d-a1c8-6f4623d7289e';

describe('WorkspaceRequirementsPage', () => {
  it('shows the selected Completed sprint name in the workspace requirement table', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url === '/api/v1/projects')
        return Promise.resolve(
          Response.json([
            {
              id: projectId,
              key: 'RIP',
              name: 'Ripple project',
              description: '',
              archivedAt: null,
              createdAt: '2026-12-18T12:00:00Z',
              updatedAt: '2026-12-18T12:00:00Z',
            },
          ]),
        );
      if (url === `/api/v1/projects/${projectId}/sprints`)
        return Promise.resolve(
          Response.json([
            {
              id: sprintId,
              projectId,
              name: 'December release',
              goal: '',
              startDate: '2026-12-01',
              endDate: '2026-12-15',
              state: 'completed',
              startedAt: '2026-12-01T09:00:00Z',
              completedAt: '2026-12-15T17:00:00Z',
              createdAt: '2026-11-28T12:00:00Z',
              updatedAt: '2026-12-15T17:00:00Z',
            },
          ]),
        );
      if (url.startsWith(`/api/v1/projects/${projectId}/requirements`))
        return Promise.resolve(
          Response.json([
            {
              id: requirementId,
              projectId,
              epicId: '1b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f',
              key: 'RIP-REQ-001',
              title: 'Completed sprint requirement',
              description: '',
              priority: 'medium',
              status: 'no_tests',
              archivedAt: null,
              createdAt: '2026-12-02T12:00:00Z',
              updatedAt: '2026-12-02T12:00:00Z',
            },
          ]),
        );
      return Promise.resolve(Response.json([]));
    });

    renderWithProviders(
      <Routes>
        <Route path="/" element={<WorkspaceRequirementsPage />} />
      </Routes>,
    );

    await screen.findByRole('heading', { name: 'All requirements' });
    fireEvent.change(screen.getByLabelText('Filter sprint'), { target: { value: sprintId } });
    const row = await screen.findByRole('row', { name: /Completed sprint requirement/ });
    expect(within(row).getByText('December release')).toBeInTheDocument();
    expect(within(row).getByText('Ripple project')).toBeInTheDocument();
    expect(within(row).getByText(projectId)).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: /RIP-REQ-001/ })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Project Name/ })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Project ID/ })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /Requirement ID/ })).toBeInTheDocument();
  });
});
