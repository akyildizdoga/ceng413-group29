import { fireEvent, screen, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../test/render';
import { TestCasesPage } from './TestCasesPage';

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('TestCasesPage', () => {
  it('shows empty state', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const path = typeof input === 'string' ? input : input instanceof Request ? input.url : input.toString();
      if (path.includes('/test-cases')) return Response.json([]);
      if (path.includes('/requirements')) return Response.json([]);
      return Response.json([]);
    });

    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/test-cases" element={<TestCasesPage />} />
      </Routes>,
      { initialEntries: ['/projects/0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f/test-cases'] },
    );

    expect(await screen.findByText('No test cases loaded')).toBeInTheDocument();
  });

  it('opens the create test case form', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const path = typeof input === 'string' ? input : input instanceof Request ? input.url : input.toString();
      if (path.includes('/test-cases')) return Response.json([]);
      if (path.includes('/requirements')) return Response.json([]);
      return Response.json([]);
    });

    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/test-cases" element={<TestCasesPage />} />
      </Routes>,
      { initialEntries: ['/projects/0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f/test-cases'] },
    );

    fireEvent.click(await screen.findByRole('button', { name: '+ Create test case' }));
    expect(screen.getByRole('heading', { name: 'Add test case' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create test case' })).toBeInTheDocument();
  });

  it('copies, archives and restores a test case', async () => {
    let archived = false;
    const testCase = {
      id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
      projectId: '0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f',
      key: 'RIP-TC-001',
      title: 'Checkout',
      preconditions: '',
      priority: 'high',
      copiedFromId: null,
      archivedAt: null,
      createdAt: '2026-12-20T12:00:00Z',
      updatedAt: '2026-12-20T12:00:00Z',
      status: 'not_run',
    };
    const calls: Array<{ method: string; path: string }> = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const path = typeof input === 'string' ? input : input instanceof Request ? input.url : input.toString();
      const method = init?.method ?? 'GET';
      calls.push({ method, path });
      if (path.includes('/test-cases') && method === 'GET')
        return Response.json([{ ...testCase, archivedAt: archived ? '2026-12-20T12:01:00Z' : null }]);
      if (method === 'POST' && path.includes('/copy'))
        return Response.json({ ...testCase, id: '8c9e6679-7425-40de-944b-e07fc1f90ae7' });
      if (method === 'POST' && path.includes('/archive')) {
        archived = true;
        return Response.json({ ...testCase, archivedAt: '2026-12-20T12:01:00Z' });
      }
      if (method === 'POST' && path.includes('/unarchive')) {
        archived = false;
        return Response.json(testCase);
      }
      if (path.includes('/requirements')) return Response.json([]);
      return Response.json([]);
    });
    vi.spyOn(window, 'confirm').mockReturnValue(false);

    renderWithProviders(
      <Routes>
        <Route path="/projects/:projectId/test-cases" element={<TestCasesPage />} />
      </Routes>,
      { initialEntries: ['/projects/0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f/test-cases'] },
    );

    await screen.findByText('Checkout');
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Archive test case' }));
    await waitFor(() => expect(calls.some((call) => call.method === 'POST' && call.path.endsWith('/copy'))).toBe(true));
    await waitFor(() =>
      expect(calls.some((call) => call.method === 'POST' && call.path.endsWith('/archive'))).toBe(true),
    );

    fireEvent.click(screen.getByRole('checkbox', { name: 'Include archived' }));
    await screen.findByRole('button', { name: 'Restore' });
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Restore test case' }));
    await waitFor(() =>
      expect(calls.some((call) => call.method === 'POST' && call.path.endsWith('/unarchive'))).toBe(true),
    );
  });
});
