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
    fireEvent.click(screen.getAllByRole('button', { name: '↓' })[0]!);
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
    vi.spyOn(globalThis, 'fetch').mockImplementation((_input, init) => {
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
