import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { testCaseWithStatusSchema } from '@ripple/shared';
import { renderWithProviders } from '../../test/render';
import { RequirementTestsPanel } from './RequirementTestsPanel';

const projectId = '0b6f8a52-3c1e-4d6a-9f0e-1a2b3c4d5e6f';
const requirementId = '9e8a17b2-2f0a-4e5d-a1c8-6f4623d7289e';
const testCase = testCaseWithStatusSchema.parse({
  id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  projectId,
  key: 'RIP-TC-001',
  title: 'Checkout',
  preconditions: '',
  priority: 'high',
  copiedFromId: null,
  archivedAt: null,
  createdAt: '2026-12-20T12:00:00Z',
  updatedAt: '2026-12-20T12:00:00Z',
  status: 'not_run',
});

beforeEach(() => {
  vi.restoreAllMocks();
});

describe('RequirementTestsPanel', () => {
  it('links and unlinks a test case', async () => {
    let linked = false;
    const calls: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const path = typeof input === 'string' ? input : input instanceof Request ? input.url : input.toString();
      calls.push(`${init?.method ?? 'GET'} ${path}`);
      if (init?.method === 'PUT') {
        linked = true;
        return new Response(null, { status: 204 });
      }
      if (init?.method === 'DELETE') {
        linked = false;
        return new Response(null, { status: 204 });
      }
      if (path.includes('/test-cases')) return Response.json(linked ? [] : [testCase]);
      if (path.includes(`/requirements/${requirementId}/tests`)) return Response.json(linked ? [testCase] : []);
      return Response.json([]);
    });

    renderWithProviders(<RequirementTestsPanel projectId={projectId} requirementId={requirementId} />);

    await screen.findByRole('option', { name: 'RIP-TC-001 · Checkout' });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: testCase.id } });
    fireEvent.click(screen.getByRole('button', { name: 'Link' }));
    await waitFor(() => expect(calls.some((call) => call.startsWith('PUT '))).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Unlink' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Unlink test case' }));
    await waitFor(() => expect(calls.some((call) => call.startsWith('DELETE '))).toBe(true));
  });

  it('shows a link mutation error', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const path = typeof input === 'string' ? input : input instanceof Request ? input.url : input.toString();
      if (init?.method === 'PUT')
        return Response.json({ error: { code: 'CONFLICT', message: 'Could not link test' } }, { status: 409 });
      if (path.includes('/test-cases')) return Response.json([testCase]);
      if (path.includes(`/requirements/${requirementId}/tests`)) return Response.json([]);
      return Response.json([]);
    });
    renderWithProviders(<RequirementTestsPanel projectId={projectId} requirementId={requirementId} />);
    await screen.findByRole('option', { name: 'RIP-TC-001 · Checkout' });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: testCase.id } });
    fireEvent.click(screen.getByRole('button', { name: 'Link' }));
    expect(await screen.findByText('Could not link test')).toBeInTheDocument();
  });

  it('shows one unlink mutation error', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const path = typeof input === 'string' ? input : input instanceof Request ? input.url : input.toString();
      if (init?.method === 'DELETE')
        return Response.json({ error: { code: 'CONFLICT', message: 'Could not unlink test' } }, { status: 409 });
      if (path.includes('/test-cases')) return Response.json([testCase]);
      if (path.includes(`/requirements/${requirementId}/tests`)) return Response.json([testCase]);
      return Response.json([]);
    });
    renderWithProviders(<RequirementTestsPanel projectId={projectId} requirementId={requirementId} />);
    await screen.findByRole('button', { name: 'Unlink' });
    fireEvent.click(screen.getByRole('button', { name: 'Unlink' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Unlink test case' }));
    expect(await screen.findByText('Could not unlink test')).toBeInTheDocument();
    expect(screen.getAllByText('Could not unlink test')).toHaveLength(1);
  });
});
