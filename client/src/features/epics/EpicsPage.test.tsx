import { fireEvent, screen, within } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { type RequirementStatus, type Epic } from '@ripple/shared';
import { epicRows, initialEpicFilters } from './EpicOverview';
import { EpicsPage } from './EpicsPage';

const epic: Epic = {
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
  it.each<{ statuses: RequirementStatus[]; expected: string }>([
    { statuses: [], expected: 'Open' },
    { statuses: ['no_tests'], expected: 'Open' },
    { statuses: ['waiting'], expected: 'In progress' },
    { statuses: ['failed', 'verified'], expected: 'In progress' },
    { statuses: ['no_tests', 'verified'], expected: 'In progress' },
    { statuses: ['verified', 'verified'], expected: 'Completed' },
  ])('summarizes $statuses as $expected', ({ statuses, expected }) => {
    const requirements = statuses.map((status) => ({ ...epic, id: crypto.randomUUID(), epicId: epic.id, status }));
    const [row] = epicRows([epic], requirements, { ...initialEpicFilters, progress: expected });
    expect(row?.progress).toBe(expected);
    expect(row?.verified).toBe(statuses.filter((status) => status === 'verified').length);
  });

  it('keeps missing data distinct from an open epic', () => {
    expect(epicRows([epic], undefined, initialEpicFilters)[0]?.progress).toBeUndefined();
  });

  it('combines search, verification and archive filters, then clears them', async () => {
    const archived = {
      ...epic,
      id: crypto.randomUUID(),
      key: 'RIP-EP-002',
      title: 'Old epic',
      archivedAt: epic.createdAt,
    };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      Response.json(String(url).endsWith('/requirements') ? [] : [epic, archived]),
    );
    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/epics" element={<EpicsPage />} />
      </Routes>,
      { initialEntries: [`/projects/${epic.projectId}/epics`] },
    );
    await screen.findByText(epic.title);
    fireEvent.click(screen.getByLabelText('Include archived'));
    fireEvent.change(screen.getByLabelText('Search epics'), { target: { value: 'ep-002' } });
    expect(screen.getByText(archived.title)).toBeInTheDocument();
    expect(screen.queryByText(epic.title)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Verification'), { target: { value: 'Completed' } });
    expect(await screen.findByText('No matching epics')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText(epic.title)).toBeInTheDocument();
    expect(screen.queryByText(archived.title)).not.toBeInTheDocument();
  });

  it('loads epics from the API', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
      Response.json(String(url).endsWith('/requirements') ? [] : [epic]),
    );
    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/epics" element={<EpicsPage />} />
      </Routes>,
      { initialEntries: [`/projects/${epic.projectId}/epics`] },
    );

    expect(await screen.findByText('Project management')).toBeInTheDocument();
    expect(screen.getByText('RIP-EP-001')).toBeInTheDocument();
  });

  it('moves visible epics across priorities without displacing archived rows', async () => {
    const hidden = { ...epic, id: crypto.randomUUID(), position: 2, archivedAt: epic.createdAt, title: 'Hidden' };
    const last = { ...epic, id: crypto.randomUUID(), position: 3, priority: 'critical', title: 'Last' };
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation((_url, init) =>
        Promise.resolve(
          init?.method === 'PUT'
            ? new Response(null, { status: 204 })
            : Response.json(String(_url).endsWith('/requirements') ? [] : [epic, hidden, last]),
        ),
      );
    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/epics" element={<EpicsPage />} />
      </Routes>,
      { initialEntries: [`/projects/${epic.projectId}/epics`] },
    );
    await screen.findByText('Last');
    expect(screen.queryByText('Hidden')).not.toBeInTheDocument();
    const dataTransfer = { setData: vi.fn() };
    fireEvent.dragStart(screen.getAllByTitle('Drag to reorder')[0]!, { dataTransfer });
    fireEvent.dragOver(screen.getByText('Last'), { dataTransfer });
    fireEvent.drop(screen.getByText('Last'), { dataTransfer });
    await vi.waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        `/api/v1/projects/${epic.projectId}/epics/order`,
        expect.objectContaining({ method: 'PUT', body: JSON.stringify({ ids: [last.id, hidden.id, epic.id] }) }),
      ),
    );
  });

  it('persists a drag move through the epic order API', async () => {
    const next = { ...epic, id: crypto.randomUUID(), position: 2, title: 'Second epic' };
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (init?.method === 'PUT') return new Response(null, { status: 204 });
      return Response.json(String(url).endsWith('/requirements') ? [] : [epic, next]);
    });
    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/epics" element={<EpicsPage />} />
      </Routes>,
      { initialEntries: [`/projects/${epic.projectId}/epics`] },
    );
    const target = await screen.findByText(next.title);
    const dataTransfer = { setData: vi.fn() };
    fireEvent.dragStart(screen.getAllByTitle('Drag to reorder')[0]!, { dataTransfer });
    fireEvent.dragOver(target, { dataTransfer });
    fireEvent.drop(target, { dataTransfer });
    await vi.waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        `/api/v1/projects/${epic.projectId}/epics/order`,
        expect.objectContaining({ method: 'PUT', body: JSON.stringify({ ids: [next.id, epic.id] }) }),
      ),
    );
  });

  it('creates an epic through the API', async () => {
    let getCount = 0;
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation((_input, init) => {
      if (String(_input).endsWith(epic.projectId))
        return Promise.resolve(Response.json({ ...epic, id: epic.projectId, key: 'RIP', name: 'Ripple' }));
      if (String(_input).endsWith('/requirements')) return Promise.resolve(Response.json([]));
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
    const form = screen.getByRole('button', { name: 'Save Epic' }).closest('form')!;
    expect(await screen.findByText('RIP — Ripple')).toBeInTheDocument();
    fireEvent.change(within(form).getByLabelText('Title'), {
      target: { value: 'Project management' },
    });
    fireEvent.change(within(form).getByLabelText('Priority'), { target: { value: 'high' } });
    fireEvent.change(within(form).getByLabelText('Description'), {
      target: { value: 'Create and manage projects.' },
    });
    fireEvent.click(within(form).getByRole('button', { name: 'Save Epic' }));

    await vi.waitFor(() =>
      expect(fetch).toHaveBeenCalledWith(
        `/api/v1/projects/${epic.projectId}/epics`,
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ title: epic.title, description: epic.description, priority: epic.priority }),
        }),
      ),
    );
    expect(await screen.findByText('Project management')).toBeInTheDocument();
  });
});
