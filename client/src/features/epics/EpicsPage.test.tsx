import { fireEvent, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { EpicsPage } from './EpicsPage';

const epic = {
  id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  projectId: '0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f',
  key: 'RIP-EP-001',
  title: 'Project management',
  description: 'Create and manage projects.',
  priority: 'high',
  position: 1,
  archivedAt: null,
  createdAt: '2026-12-18T12:00:00Z',
  updatedAt: '2026-12-18T12:00:00Z',
};

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('EpicsPage', () => {
  it('loads epics from the API', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json([epic]));
    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/epics" element={<EpicsPage />} />
      </Routes>,
      { initialEntries: [`/projects/${epic.projectId}/epics`] },
    );

    expect(await screen.findByText('Project management')).toBeInTheDocument();
    expect(screen.getByText('RIP-EP-001')).toBeInTheDocument();
  });

  it('creates an epic through the API', async () => {
    let getCount = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation((_input, init) => {
      if (init?.method === 'POST') return Promise.resolve(Response.json(epic));
      getCount += 1;
      return Promise.resolve(Response.json(getCount === 1 ? [] : [epic]));
    });
    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/epics" element={<EpicsPage />} />
      </Routes>,
      { initialEntries: [`/projects/${epic.projectId}/epics`] },
    );

    expect(await screen.findByText('No epics loaded')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '+ Create epic' }));
    const form = screen.getByRole('button', { name: 'Create epic' }).closest('form')!;
    fireEvent.change(within(form).getByLabelText('Title'), {
      target: { value: 'Project management' },
    });
    fireEvent.change(within(form).getByLabelText('Priority'), { target: { value: 'high' } });
    fireEvent.change(within(form).getByLabelText('Description'), {
      target: { value: 'Create and manage projects.' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Create epic' }));

    expect(await screen.findByText('Project management')).toBeInTheDocument();
  });
});
