import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { ProjectsPage } from './ProjectsPage';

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

describe('ProjectsPage', () => {
  it('loads projects from the API', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json([project]));
    renderWithProviders(<ProjectsPage />);

    expect(await screen.findByText('Ripple')).toBeInTheDocument();
    expect(screen.getByText('RIP')).toBeInTheDocument();
  });

  it('creates a project through the API', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(Response.json(project))
      .mockResolvedValueOnce(Response.json([project]));
    renderWithProviders(<ProjectsPage />);

    expect(await screen.findByText('No projects loaded')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '+ Create project' }));
    const form = screen.getByRole('button', { name: 'Create project' }).closest('form')!;
    fireEvent.change(within(form).getByLabelText('Project key'), { target: { value: 'rip' } });
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Ripple' } });
    fireEvent.change(within(form).getByLabelText('Description'), {
      target: { value: 'Project tracker' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Create project' }));

    expect(await screen.findByText('Ripple')).toBeInTheDocument();
  });
});
