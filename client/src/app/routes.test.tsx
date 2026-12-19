import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../api/queryClient';
import { mockFetchJson } from '../test/render';
import { appRouteObjects } from './routes';

describe('application routes', () => {
  it.each([
    ['/', 'Projects'],
    ['/projects/p1', 'Ripple Platform overview'],
    ['/projects/p1/settings', 'Project settings'],
    ['/projects/p1/epics', 'Epics'],
    ['/projects/p1/requirements', 'Requirements'],
    ['/projects/p1/requirements/r1', 'Requirement detail'],
    ['/projects/p1/test-cases', 'Test cases'],
    ['/projects/p1/test-cases/t1', 'Test case detail'],
    ['/projects/p1/runs/r1', 'Test run'],
    ['/projects/p1/sprints', 'Sprints'],
    ['/projects/p1/sprints/s1', 'Sprint board'],
  ])('renders the exact route %s', async (path, heading) => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url === '/api/v1/projects/p1') {
        return Promise.resolve(
          Response.json({
            id: '0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f',
            key: 'RIP',
            name: 'Ripple',
            description: '',
            archivedAt: null,
            createdAt: '2026-12-18T12:00:00Z',
            updatedAt: '2026-12-18T12:00:00Z',
          }),
        );
      }
      return Promise.resolve(Response.json({ name: 'Ripple', version: '1.2.3', database: 'up' }));
    });
    const router = createMemoryRouter(appRouteObjects, { initialEntries: [path] });
    render(
      <QueryClientProvider client={createQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
  });

  it('uses the previous overview visual layout without mock counts', async () => {
    mockFetchJson({ name: 'Ripple', version: '1.2.3', database: 'up' });
    const router = createMemoryRouter(appRouteObjects, { initialEntries: ['/projects/p1'] });
    render(
      <QueryClientProvider client={createQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Ripple Platform overview' })).toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(4);
    expect(screen.getAllByText('No data loaded')).toHaveLength(4);
    expect(screen.getByText('Traceability')).toBeInTheDocument();
    expect(screen.getByText('Live status')).toBeInTheDocument();
  });

  it('shows the six project navigation links on nested project routes', async () => {
    mockFetchJson({ name: 'Ripple', version: '1.2.3', database: 'up' });
    const router = createMemoryRouter(appRouteObjects, {
      initialEntries: ['/projects/p1/requirements/r1'],
    });
    render(
      <QueryClientProvider client={createQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    const navigation = await screen.findByRole('navigation', { name: 'Project navigation' });
    const links = within(navigation).getAllByRole('link');
    expect(links).toHaveLength(6);
    expect(within(navigation).getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/projects/p1');
    expect(within(navigation).getByRole('link', { name: 'Epics' })).toHaveAttribute('href', '/projects/p1/epics');
    expect(within(navigation).getByRole('link', { name: 'Requirements' })).toHaveAttribute(
      'href',
      '/projects/p1/requirements',
    );
    expect(within(navigation).getByRole('link', { name: 'Test cases' })).toHaveAttribute(
      'href',
      '/projects/p1/test-cases',
    );
    expect(within(navigation).getByRole('link', { name: 'Sprints' })).toHaveAttribute('href', '/projects/p1/sprints');
    expect(within(navigation).getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/projects/p1/settings');
    expect(within(navigation).queryByText('Tasks')).not.toBeInTheDocument();
    expect(within(navigation).queryByText('Board')).not.toBeInTheDocument();
    expect(within(navigation).queryByText('Test runs')).not.toBeInTheDocument();
  });
});
