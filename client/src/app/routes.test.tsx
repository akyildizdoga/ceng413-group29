import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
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
    mockFetchJson({ name: 'Ripple', version: '1.2.3', database: 'up' });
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
});
