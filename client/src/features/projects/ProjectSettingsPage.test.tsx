import { fireEvent, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { ProjectSettingsPage } from './ProjectSettingsPage';

const project = {
  id: '0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f',
  key: 'RIP',
  name: 'Ripple',
  description: 'Project tracker',
  archivedAt: null,
  createdAt: '2026-12-18T12:00:00Z',
  updatedAt: '2026-12-18T12:00:00Z',
};

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('ProjectSettingsPage', () => {
  it('loads a project and updates its details', async () => {
    let getCount = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation((_input, init) => {
      if (init?.method === 'PATCH') {
        return Promise.resolve(Response.json({ ...project, name: 'Updated Ripple' }));
      }
      getCount += 1;
      return Promise.resolve(Response.json(getCount === 1 ? project : { ...project, name: 'Updated Ripple' }));
    });
    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/settings" element={<ProjectSettingsPage />} />
      </Routes>,
      { initialEntries: [`/projects/${project.id}/settings`] },
    );

    expect(await screen.findByText('Ripple')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const form = screen.getByRole('button', { name: 'Save' }).closest('form')!;
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Updated Ripple' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));

    expect(await screen.findByText('Updated Ripple')).toBeInTheDocument();
  });
});
