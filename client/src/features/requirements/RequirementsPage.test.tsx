import { fireEvent, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { RequirementsPage } from './RequirementsPage';

const projectId = '0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f';
const epic = {
  id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  projectId,
  key: 'RIP-EP-001',
  title: 'Project management',
  description: '',
  priority: 'high',
  position: 1,
  archivedAt: null,
  createdAt: '2026-12-18T12:00:00Z',
  updatedAt: '2026-12-18T12:00:00Z',
};
const requirement = {
  id: '9e8a17b2-2f0a-4e5d-a1c8-6f4623d7289e',
  projectId,
  epicId: epic.id,
  key: 'RIP-REQ-001',
  title: 'Create a project',
  description: 'Project creation',
  priority: 'high',
  archivedAt: null,
  createdAt: '2026-12-18T12:00:00Z',
  updatedAt: '2026-12-18T12:00:00Z',
  status: 'no_tests',
};
const sprint = {
  id: '3f0fc531-7da7-49e9-9237-f9e5f18d80ea',
  projectId,
  name: 'Sprint 1',
  goal: '',
  startDate: '2026-12-18',
  endDate: '2026-12-25',
  state: 'active',
  startedAt: '2026-12-18T12:00:00Z',
  completedAt: null,
  createdAt: '2026-12-18T12:00:00Z',
  updatedAt: '2026-12-18T12:00:00Z',
};

beforeEach(() => {
  vi.restoreAllMocks();
});

function renderPage(search = '') {
  renderWithProviders(
    <Routes>
      <Route path="/projects/:projectId/requirements" element={<RequirementsPage />} />
    </Routes>,
    { initialEntries: [`/projects/${projectId}/requirements` + search] },
  );
}

describe('RequirementsPage', () => {
  it('loads requirements, epics and sprint filter options', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/epics')) return Promise.resolve(Response.json([epic]));
      if (url.includes('/sprints')) return Promise.resolve(Response.json([sprint]));
      return Promise.resolve(Response.json([requirement]));
    });
    renderPage();

    expect(await screen.findByText('Create a project')).toBeInTheDocument();
    expect(screen.getByText('RIP-REQ-001')).toBeInTheDocument();
    expect(within(screen.getByRole('link', { name: /RIP-REQ-001/ })).getByText('No Tests')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Project management' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Sprint 1' })).toBeInTheDocument();
  });

  it('opens the requirement form from the section shortcut', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) =>
      Promise.resolve(Response.json(String(input).includes('/epics') ? [epic] : [])),
    );
    renderPage('?create=1');
    expect(await screen.findByRole('button', { name: 'Create requirement' })).toBeInTheDocument();
    expect(screen.getByLabelText('Epic')).toBeInTheDocument();
  });

  it('sorts table rows and clears the applied filters', async () => {
    const other = { ...requirement, id: crypto.randomUUID(), key: 'RIP-REQ-002', title: 'Another requirement' };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      return Response.json(
        url.includes('/epics') ? [epic] : url.includes('/sprints') ? [sprint] : [requirement, other],
      );
    });
    renderPage();
    await screen.findByText(requirement.title);
    fireEvent.click(screen.getByRole('button', { name: 'Table' }));
    fireEvent.click(screen.getByRole('button', { name: 'Requirement' }));
    expect(within(screen.getAllByRole('row')[1]!).getByText(other.title)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Filter priority'), { target: { value: 'high' } });
    expect(screen.getByRole('button', { name: 'Remove high' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByLabelText('Filter priority')).toHaveValue('');
  });

  it('opens the correct epic from its add requirement link', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
      Response.json(String(input).includes('/epics') ? [epic] : []),
    );
    renderPage('?create=1&epic=' + epic.id);
    const modal = await screen.findByRole('dialog', { name: 'Create requirement' });
    expect(within(modal).getByLabelText('Epic')).toHaveValue(epic.id);
    fireEvent.click(within(modal).getByLabelText('Close dialog'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('creates a requirement through the API', async () => {
    let created = false;
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (init?.method === 'POST') {
        created = true;
        return Promise.resolve(Response.json({ ...requirement, status: undefined }, { status: 201 }));
      }
      if (url.includes('/epics')) return Promise.resolve(Response.json([epic]));
      if (url.includes('/sprints')) return Promise.resolve(Response.json([sprint]));
      return Promise.resolve(Response.json(created ? [requirement] : []));
    });
    renderPage();

    expect(await screen.findByText('No requirements loaded')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '+ Create requirement' }));
    const form = screen.getByRole('button', { name: 'Create requirement' }).closest('form')!;
    fireEvent.change(within(form).getByLabelText('Epic'), { target: { value: epic.id } });
    fireEvent.change(within(form).getByLabelText('Title'), { target: { value: 'Create a project' } });
    fireEvent.change(within(form).getByLabelText('Description'), {
      target: { value: 'Project creation' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Create requirement' }));

    expect(await screen.findByText('Create a project')).toBeInTheDocument();
  });
});
