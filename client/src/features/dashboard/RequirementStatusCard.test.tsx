import { fireEvent, screen, within } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { ProjectDashboardPage } from './ProjectDashboardPage';

const timestamp = '2026-12-19T12:00:00Z';
const base = { description: '', archivedAt: null, createdAt: timestamp, updatedAt: timestamp };
const projects = ['AA', 'BB'].map((key) => ({ ...base, id: crypto.randomUUID(), key, name: key }));
const [first, second] = [projects[0]!, projects[1]!] as const;
const requirement = (project: typeof first, status: string) => ({
  ...base,
  id: crypto.randomUUID(),
  projectId: project.id,
  epicId: crypto.randomUUID(),
  key: project.key + '-REQ-001',
  title: 'Requirement ' + project.key,
  priority: 'medium',
  status,
});

describe('Requirement status on the Dashboard', () => {
  it('totals multiple projects and links each result to the correct requirement', async () => {
    const waiting = requirement(first, 'waiting');
    const verified = requirement(second, 'verified');
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const path = String(input);
      if (path === '/api/v1/projects') return Response.json(projects);
      if (path === `/api/v1/projects/${first.id}/requirements`) return Response.json([waiting]);
      if (path === `/api/v1/projects/${second.id}/requirements`) return Response.json([verified]);
      return new Response(null, { status: 404 });
    });
    renderWithProviders(<ProjectDashboardPage />);
    const card = within(screen.getByRole('region', { name: 'Requirement status' }));
    await card.findByText('Waiting for Tests');
    const rows = card.getAllByRole('definition');
    expect(rows).toHaveLength(3);
    for (const [index, row] of rows.entries()) {
      expect(within(row).getByText(index === 1 ? '0' : '1')).toBeInTheDocument();
      expect(within(row).getByText(index === 1 ? '0%' : '50%')).toBeInTheDocument();
    }
    expect(card.queryByText('No Tests')).not.toBeInTheDocument();
    fireEvent.click(card.getByRole('button', { name: 'View all' }));
    expect(card.getByRole('link', { name: /BB-REQ-001/ })).toHaveAttribute(
      'href',
      `/projects/${second.id}/requirements/${verified.id}`,
    );
    fireEvent.click(card.getByRole('button', { name: 'Show less' }));
    expect(card.queryByRole('link')).not.toBeInTheDocument();
  });

  it('includes untested requirements and only queries the selected project', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input) =>
        Response.json(String(input).endsWith('/requirements') ? [requirement(first, 'no_tests')] : []),
      );
    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId" element={<ProjectDashboardPage />} />
      </Routes>,
      { initialEntries: ['/projects/' + first.id] },
    );
    expect(await screen.findByText('No Tests')).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch.mock.calls.every(([url]) => String(url).startsWith(`/api/v1/projects/${first.id}/`))).toBe(true);
    expect(fetch).toHaveBeenCalledWith(`/api/v1/projects/${first.id}/requirements`, expect.anything());
  });

  it('does not present partial totals when a project fails to load', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const path = String(input);
      if (path === '/api/v1/projects') return Response.json(projects);
      if (path.includes(first.id)) return Response.json([requirement(first, 'verified')]);
      return new Response(null, { status: 500 });
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderWithProviders(<ProjectDashboardPage />, { queryClient });
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load all requirement statuses');
    expect(screen.queryByRole('definition')).not.toBeInTheDocument();
  });

  it('shows an empty state without percentages when there are no projects', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json([]));
    renderWithProviders(<ProjectDashboardPage />);
    expect(await screen.findByText('No active requirements yet.')).toBeInTheDocument();
    expect(screen.queryByRole('definition')).not.toBeInTheDocument();
  });
});
