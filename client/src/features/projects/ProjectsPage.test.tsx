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

  it('filters by project key and toggles list view', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      Response.json(String(url) === '/api/v1/projects' ? [project] : []),
    );
    renderWithProviders(<ProjectsPage />);
    await screen.findByText(project.name);
    fireEvent.click(screen.getByRole('button', { name: 'List' }));
    expect(screen.getByRole('button', { name: 'Archive' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'List' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.change(screen.getByLabelText('Search projects'), { target: { value: 'missing' } });
    expect(screen.getByText('No matching projects')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search projects'), { target: { value: 'rip' } });
    expect(screen.getByText(project.name)).toBeInTheDocument();
  });

  it('archives a project, shows it on request and restores it to the active list', async () => {
    let archivedAt: string | null = null;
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
    expect(await screen.findByRole('link', { name: 'Project settings for Ripple' })).toHaveAttribute(
      'href',
      `/projects/${project.id}/settings`,
    );
    const archive = await screen.findByRole('button', { name: 'Archive' });
    expect(archive.closest('details')).toBeNull();
    fireEvent.click(archive);
    expect(screen.getByRole('dialog')).toHaveTextContent(project.name);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
    fireEvent.click(archive);
    fireEvent.click(screen.getByRole('button', { name: 'Archive project' }));
    expect(await screen.findByText('No projects loaded')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith(
      `/api/v1/projects/${project.id}/archive`,
      expect.objectContaining({ method: 'POST' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Archived' }));
    expect(await screen.findByText('Archived', { selector: 'span' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restore' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    fireEvent.click(screen.getByRole('button', { name: 'Restore project' }));
    await screen.findByText('No archived projects');
    expect(fetch).toHaveBeenCalledWith(
      `/api/v1/projects/${project.id}/unarchive`,
      expect.objectContaining({ method: 'POST' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Active' }));
    expect(await screen.findByText(project.name)).toBeInTheDocument();
    expect(screen.queryByText('Archived', { selector: 'span' })).not.toBeInTheDocument();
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
    expect(within(form).getByLabelText('Project key')).toHaveAccessibleDescription('3/10 characters');
    expect(within(form).getByLabelText('Name')).toHaveAttribute('maxlength', '120');
    expect(within(form).getByLabelText('Description')).toHaveAttribute('maxlength', '10000');
    fireEvent.change(within(form).getByLabelText('Name'), { target: { value: 'Ripple' } });
    fireEvent.change(within(form).getByLabelText('Description'), {
      target: { value: 'Project tracker' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Create project' }));

    expect(await screen.findByText('Ripple')).toBeInTheDocument();
    expect(await screen.findByText('/projects/' + project.id)).toBeInTheDocument();
  });
});
