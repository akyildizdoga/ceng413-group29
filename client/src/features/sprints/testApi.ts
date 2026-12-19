import { QueryClient } from '@tanstack/react-query';
import type { RequirementWithStatus, Sprint } from '@ripple/shared';
import { vi } from 'vitest';

// Test helpers for the sprints feature (stream A): a fetch mock that answers by method + path, and
// objects that pass the shared schemas. Used only by the *.test.tsx files next to it.

export const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
export const SPRINT_ID = '44444444-4444-4444-8444-444444444444';
const CREATED = '2026-12-19T10:00:00.000Z';

export function makeSprint(values: Partial<Sprint> = {}): Sprint {
  return {
    id: SPRINT_ID,
    projectId: PROJECT_ID,
    name: 'Sprint 1',
    goal: 'Ship the sprint pages',
    startDate: '2026-12-15',
    endDate: '2026-12-22',
    state: 'planned',
    startedAt: null,
    completedAt: null,
    createdAt: CREATED,
    updatedAt: CREATED,
    ...values,
  };
}

export function makeRequirement(n: number, values: Partial<RequirementWithStatus> = {}): RequirementWithStatus {
  const digits = String(n).padStart(3, '0');
  return {
    id: `55555555-5555-4555-8555-555555555${digits}`,
    projectId: PROJECT_ID,
    epicId: '66666666-6666-4666-8666-666666666666',
    key: `RIP-REQ-${digits}`,
    title: `Requirement ${n}`,
    description: '',
    priority: 'medium',
    archivedAt: null,
    createdAt: CREATED,
    updatedAt: CREATED,
    status: 'no_tests',
    ...values,
  };
}

export const apiError = (code: string, message: string) => ({ error: { code, message } });

/** The server's catch-all answer for a path it has no route for (e.g. an endpoint not deployed yet). */
export const missingRoute = (method: string, path: string) => ({
  status: 404,
  body: apiError('NOT_FOUND', `No API route for ${method} ${path}`),
});

export type Route = { method: string; path: string; status?: number; body?: unknown | (() => unknown) };

/** Mocks fetch: the last route with the same method and path answers; anything else is a 404. */
export function mockApi(routes: Route[]) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const path = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
    const method = init?.method ?? 'GET';
    const route = routes.findLast((r) => r.method === method && r.path === path);
    if (!route) {
      return json(404, apiError('NOT_FOUND', `No mock for ${method} ${path}`));
    }
    const body = typeof route.body === 'function' ? route.body() : route.body;
    const status = route.status ?? 200;
    if (status === 204 || body === undefined) return new Response(null, { status: status === 200 ? 204 : status });
    return json(status, body);
  });
}

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** The calls made to one method + path. */
export function callsTo(spy: ReturnType<typeof mockApi>, method: string, path: string): unknown[] {
  return spy.mock.calls.filter(([input, init]) => input === path && (init?.method ?? 'GET') === method);
}

/** A query client without retries, so failed requests show their error at once. */
export function testQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
}
