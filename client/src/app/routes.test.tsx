import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '../api/queryClient';
import { mockFetchJson } from '../test/render';
import { appRouteObjects } from './routes';

describe('application routes', () => {
  it.each([
    ['/', 'Ripple Platform overview'],
    ['/projects', 'Ripple Platform overview'],
    ['/?section=projects', 'Projects'],
    ['/?section=traceability', 'Traceability Matrix'],
    ['/projects/p1', 'Ripple Platform overview'],
    ['/projects/p1/settings', 'Project settings'],
    ['/projects/p1/epics', 'Epics'],
    ['/projects/p1/requirements', 'Requirements'],
    [
      '/projects/0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f/requirements/9e8a17b2-2f0a-4e5d-a1c8-6f4623d7289e',
      'Requirement detail',
    ],
    ['/projects/p1/test-cases', 'Test cases'],
    ['/projects/p1/traceability', 'Traceability Matrix'],
    ['/projects/p1/test-cases/t1', 'Test case'],
    ['/projects/p1/runs/r1', 'Test run'],
    ['/projects/p1/sprints', 'Sprints'],
    ['/projects/p1/sprints/s1', 'Sprint board'],
  ])('renders the exact route %s', async (path, heading) => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url === '/api/v1/requirements/9e8a17b2-2f0a-4e5d-a1c8-6f4623d7289e') {
        return Promise.resolve(
          Response.json({
            id: '9e8a17b2-2f0a-4e5d-a1c8-6f4623d7289e',
            projectId: '0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f',
            epicId: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
            key: 'RIP-REQ-001',
            title: 'Requirement',
            description: '',
            priority: 'medium',
            status: 'no_tests',
            archivedAt: null,
            createdAt: '2026-12-18T12:00:00Z',
            updatedAt: '2026-12-18T12:00:00Z',
          }),
        );
      }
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
      if (url !== '/api/v1/meta') return Promise.resolve(Response.json([]));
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

  it('opens Dashboard directly without a project and keeps workspace links usable', async () => {
    mockFetchJson({ name: 'Ripple', version: '1.2.3', database: 'up' });
    const router = createMemoryRouter(appRouteObjects, { initialEntries: ['/'] });
    render(
      <QueryClientProvider client={createQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
    expect(await screen.findByRole('heading', { name: 'Ripple Platform overview' })).toBeInTheDocument();
    expect(screen.queryByText('Choose a project to open Dashboard.')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page');
    const main = within(screen.getByRole('main'));
    expect(main.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/?section=epics',
      '/?section=requirements',
      '/?section=sprints',
      '/?section=test-cases',
    ]);
    fireEvent.click(main.getByRole('button', { name: 'Browse requirements' }));
    expect(await screen.findByRole('heading', { name: 'Requirements' })).toBeInTheDocument();
  });

  it('routes the workspace Dashboard create shortcut into the project requirement form', async () => {
    const projectIds = ['0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f', '1b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f'];
    const epicId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url === '/api/v1/meta')
        return Promise.resolve(Response.json({ name: 'Ripple', version: '1.2.3', database: 'up' }));
      if (url === '/api/v1/projects')
        return Promise.resolve(
          Response.json(
            projectIds.map((id, index) => ({
              id,
              key: `RIP${index + 1}`,
              name: `Project ${index + 1}`,
              description: '',
              archivedAt: null,
              createdAt: '2026-12-18T12:00:00Z',
              updatedAt: '2026-12-18T12:00:00Z',
            })),
          ),
        );
      if (url === `/api/v1/projects/${projectIds[0]}/epics`)
        return Promise.resolve(
          Response.json([
            {
              id: epicId,
              projectId: projectIds[0],
              key: 'RIP1-EP-001',
              title: 'Workspace epic',
              description: '',
              priority: 'medium',
              position: 0,
              archivedAt: null,
              createdAt: '2026-12-18T12:00:00Z',
              updatedAt: '2026-12-18T12:00:00Z',
            },
          ]),
        );
      return Promise.resolve(Response.json([]));
    });

    const router = createMemoryRouter(appRouteObjects, { initialEntries: ['/'] });
    render(
      <QueryClientProvider client={createQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: '+ Create requirement' }));
    const picker = await screen.findByRole('dialog', { name: 'Choose a project' });
    fireEvent.change(within(picker).getByLabelText('Project'), { target: { value: projectIds[0] } });
    fireEvent.click(within(picker).getByRole('button', { name: 'Continue' }));

    expect(await screen.findByRole('dialog', { name: 'Create requirement' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/projects/${projectIds[0]}/requirements`);
    expect(router.state.location.search).toBe('?create=1');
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
    expect(screen.getByRole('link', { name: 'Traceability' })).toBeInTheDocument();
    expect(screen.getByText('Live status')).toBeInTheDocument();
  });

  it('keeps all sections available on the projects page and remembers the selected destination', async () => {
    const id = '0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f';
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url === '/api/v1/projects')
        return Promise.resolve(
          Response.json([
            {
              id,
              key: 'RIP',
              name: 'Workspace',
              description: '',
              archivedAt: null,
              createdAt: '2026-12-18T12:00:00Z',
              updatedAt: '2026-12-18T12:00:00Z',
            },
          ]),
        );
      if (url === '/api/v1/meta')
        return Promise.resolve(Response.json({ name: 'Ripple', version: '1.2.3', database: 'up' }));
      if (url === `/api/v1/projects/${id}/requirements`)
        return Promise.resolve(
          Response.json([
            {
              id: crypto.randomUUID(),
              projectId: id,
              epicId: crypto.randomUUID(),
              key: 'RIP-REQ-001',
              title: 'Workspace requirement',
              description: '',
              priority: 'medium',
              status: 'no_tests',
              archivedAt: null,
              createdAt: '2026-12-18T12:00:00Z',
              updatedAt: '2026-12-18T12:00:00Z',
              linkedTestCount: 0,
            },
          ]),
        );
      return Promise.resolve(Response.json([]));
    });
    const router = createMemoryRouter(appRouteObjects, { initialEntries: ['/?section=projects'] });
    render(
      <QueryClientProvider client={createQueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('link', { name: 'Workspace' })).toHaveAttribute('href', '/projects/' + id);
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const dialog = await screen.findByRole('dialog', { name: 'Search workspace' });
    fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: 'rip' } });
    expect(
      within(dialog)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toContain('/projects/' + id);
    fireEvent.click(within(dialog).getByLabelText('Close dialog'));
    const nav = within(screen.getByRole('navigation', { name: 'Project navigation' }));
    expect(nav.getAllByRole('link')).toHaveLength(7);
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    expect(screen.getAllByRole('button', { name: /Switch to (light|dark) mode/ })).toHaveLength(1);
    fireEvent.click(nav.getByRole('link', { name: 'Requirements' }));
    expect(await screen.findByRole('heading', { name: 'Requirements' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'All requirements' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open navigation' })).toHaveAttribute('aria-expanded', 'false');
    expect(await screen.findByText('Workspace requirement')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Project Name/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', { name: 'All projects' }));
    expect(await screen.findByRole('heading', { name: 'Projects' })).toBeInTheDocument();
  });

  it.each(['epics', 'requirements'])(
    'opens the workspace %s view and keeps project-scoped creation available',
    async (section) => {
      const id = '0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f';
      const project = {
        id,
        key: 'RIP',
        name: 'Workspace',
        description: '',
        archivedAt: null,
        createdAt: '2026-12-18T12:00:00Z',
        updatedAt: '2026-12-18T12:00:00Z',
      };
      const recordId = crypto.randomUUID();
      const record = {
        id: recordId,
        projectId: id,
        title: 'Visible record',
        description: '',
        priority: 'high',
        archivedAt: null,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
        ...(section === 'epics'
          ? { key: 'RIP-EP-001', position: 1 }
          : { key: 'RIP-REQ-001', epicId: crypto.randomUUID(), status: 'no_tests' }),
      };
      vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
        const url = String(input);
        if (url === '/api/v1/projects')
          return Promise.resolve(
            Response.json([project, { ...project, id: crypto.randomUUID(), key: 'AB', name: 'Other' }]),
          );
        if (url === `/api/v1/projects/${id}`) return Promise.resolve(Response.json(project));
        if (url === `/api/v1/projects/${id}/epics?includeArchived=true`)
          return Promise.resolve(Response.json(section === 'epics' ? [record] : []));
        if (url === `/api/v1/projects/${id}/requirements`)
          return Promise.resolve(Response.json(section === 'requirements' ? [record] : []));
        if (url === `/api/v1/projects/${id}/sprints`) return Promise.resolve(Response.json([]));
        if (url === '/api/v1/meta')
          return Promise.resolve(Response.json({ name: 'Ripple', version: '1.2.3', database: 'up' }));
        return Promise.resolve(Response.json([]));
      });
      const router = createMemoryRouter(appRouteObjects, { initialEntries: ['/?section=' + section] });
      render(
        <QueryClientProvider client={createQueryClient()}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      );
      if (section === 'epics') {
        expect(await screen.findByRole('heading', { name: 'Epic List' })).toBeInTheDocument();
        expect(await screen.findByText('Visible record')).toBeInTheDocument();
        expect(screen.getByText('Workspace')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: '+ Create epic' }));
        const dialog = await screen.findByRole('dialog', { name: 'Create epic' });
        expect(within(dialog).getByRole('combobox', { name: 'Project' })).toHaveValue(id);
        expect(within(dialog).getByRole('option', { name: 'AB — Other' })).toBeInTheDocument();
        expect(router.state.location.pathname).toBe('/');
        expect(router.state.location.search).toBe('?section=epics');
        return;
      }

      expect(await screen.findByRole('link', { name: /Visible record/ })).toHaveAttribute(
        'href',
        `/projects/${id}/requirements/${recordId}`,
      );
      expect(screen.getByRole('heading', { name: 'All requirements' })).toBeInTheDocument();
      expect(screen.queryByText('No active requirements.')).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: '+ Create requirement' }));
      const projectPicker = await screen.findByRole('dialog', { name: 'Choose a project' });
      expect(within(projectPicker).getByRole('combobox', { name: 'Project' })).toHaveValue(id);
      fireEvent.click(within(projectPicker).getByRole('button', { name: 'Continue' }));
      expect(
        await screen.findByText('Every requirement belongs to an epic. Create an epic first.'),
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole('link', { name: 'Create epic →' }));
      expect(await screen.findByRole('button', { name: 'Save Epic' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe('/projects/' + id + '/epics');
    },
  );

  it('shows project navigation including Traceability after Test cases', async () => {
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
    expect(links).toHaveLength(7);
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
    const navLabels = links.map((link) => link.textContent?.trim());
    expect(navLabels.indexOf('Traceability')).toBe(navLabels.indexOf('Test cases') + 1);
    expect(within(navigation).getByRole('link', { name: 'Traceability' })).toHaveAttribute(
      'href',
      '/projects/p1/traceability',
    );
    expect(within(navigation).getByRole('link', { name: 'Sprints' })).toHaveAttribute('href', '/projects/p1/sprints');
    expect(within(navigation).getByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/projects/p1/settings');
    expect(within(navigation).queryByText('Tasks')).not.toBeInTheDocument();
    expect(within(navigation).queryByText('Board')).not.toBeInTheDocument();
    expect(within(navigation).queryByText('Test runs')).not.toBeInTheDocument();
  });
});
