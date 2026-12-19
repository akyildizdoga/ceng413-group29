import type { StepResult, TestRun, TestRunDetail } from '@ripple/shared';
import { vi } from 'vitest';

// Test helpers for the runs feature (stream D): a fetch mock that answers by method + path, and
// run objects that pass the shared schemas. Used only by the *.test.tsx files next to it.

export const PROJECT_ID = '11111111-1111-4111-8111-111111111111';
export const TEST_CASE_ID = '22222222-2222-4222-8222-222222222222';
export const RUN_ID = '33333333-3333-4333-8333-333333333333';
const STARTED = '2026-12-19T10:00:00.000Z';

export function makeStep(position: number, values: Partial<StepResult> = {}): StepResult {
  return {
    id: `00000000-0000-4000-8000-00000000000${position}`,
    runId: RUN_ID,
    stepId: null,
    position,
    actionSnapshot: `Action ${position}`,
    expectedSnapshot: `Expected ${position}`,
    outcome: null,
    actualResult: '',
    comment: '',
    recordedBy: null,
    recordedAt: null,
    ...values,
  };
}

export function makeRun(values: Partial<TestRunDetail> = {}): TestRunDetail {
  return {
    id: RUN_ID,
    projectId: PROJECT_ID,
    testCaseId: TEST_CASE_ID,
    sprintId: null,
    state: 'in_progress',
    outcome: 'in_progress',
    executedBy: 'Tester',
    notes: '',
    startedAt: STARTED,
    finishedAt: null,
    requirementIds: [],
    createdAt: STARTED,
    updatedAt: STARTED,
    steps: [makeStep(1), makeStep(2)],
    ...values,
  };
}

/** A run as listed by GET /test-cases/:id/runs (no steps). */
export function listed(run: TestRunDetail): TestRun {
  const { steps: _steps, ...rest } = run;
  return rest;
}

export type Route = { method: string; path: string; status?: number; body: unknown | (() => unknown) };

/** Mocks fetch: the first route with the same method and path answers; anything else is a 404. */
export function mockApi(routes: Route[]) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const path = typeof input === 'string' ? input : input instanceof URL ? input.pathname : input.url;
    const method = init?.method ?? 'GET';
    const route = routes.find((r) => r.method === method && r.path === path);
    const status = route ? (route.status ?? 200) : 404;
    const body = route
      ? typeof route.body === 'function'
        ? route.body()
        : route.body
      : { error: { code: 'NOT_FOUND', message: `No mock for ${method} ${path}` } };
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  });
}

/** The calls made to one method + path, with their parsed JSON bodies. */
export function callsTo(spy: ReturnType<typeof mockApi>, method: string, path: string): unknown[] {
  return spy.mock.calls
    .filter(([input, init]) => input === path && (init?.method ?? 'GET') === method)
    .map(([, init]) => (typeof init?.body === 'string' ? JSON.parse(init.body) : undefined));
}
