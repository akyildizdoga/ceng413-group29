import { fireEvent, screen, within } from '@testing-library/react';
import { useLocation } from 'react-router';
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

function CurrentPath() {
  return <output>{useLocation().pathname}</output>;
}

describe('ProjectsPage', () => {
  it('loads projects from the API', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json([project]));
    renderWithProviders(<ProjectsPage />);

    expect(await screen.findByText('Ripple')).toBeInTheDocument();
    expect(screen.getByText('RIP')).toBeInTheDocument();
  });

  it('archives a project, shows it on request and restores it to the active list', async () => {
    let archivedAt: string | null = null;
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (init?.method === 'POST') {
        archivedAt = url.endsWith('/archive') ? project.updatedAt : null;
        return Promise.resolve(Response.json({ ...project, archivedAt }));
      }
      return Promise.resolve(
        Response.json(archivedAt && !url.includes('includeArchived=true') ? [] : [{ ...project, archivedAt }]),
      );
    });
    renderWithProviders(<ProjectsPage />);
    const archive = await screen.findByRole('button', { name: 'Archive' });
    fireEvent.click(archive);
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining(project.name));
    expect(fetch).toHaveBeenCalledTimes(1);
    fireEvent.click(archive);
    expect(await screen.findByText('No projects loaded')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      `/api/v1/projects/${project.id}/archive`,
      expect.objectContaining({ method: 'POST' }),
    );
    const checkbox = screen.getByRole('checkbox', { name: 'Include archived projects' });
    fireEvent.click(checkbox);
    expect(await screen.findByText('Archived')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    await screen.findByRole('button', { name: 'Archive' });
    expect(fetch).toHaveBeenCalledWith(
      `/api/v1/projects/${project.id}/unarchive`,
      expect.objectContaining({ method: 'POST' }),
    );
    fireEvent.click(checkbox);
    expect(await screen.findByText(project.name)).toBeInTheDocument();
    expect(screen.queryByText('Archived')).not.toBeInTheDocument();
  });

  it('creates a project through the API', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(Response.json(project))
      .mockResolvedValueOnce(Response.json([project]));
    renderWithProviders(
      <>
        <ProjectsPage />
        <CurrentPath />
      </>,
    );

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
    expect(await screen.findByText('/projects/' + project.id)).toBeInTheDocument();
  });
});
