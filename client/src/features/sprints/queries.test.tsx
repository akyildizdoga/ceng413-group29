import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { ApiRequestError } from '../../api/http';
import { projectKey } from '../../api/queryKeys';
import { completionWarning } from './completionWarning';
import {
  isMissingApiRoute,
  selectActiveSprint,
  sprintBoardKey,
  sprintKey,
  sprintRequirementsKey,
  sprintsKey,
  useActiveSprint,
  useAddSprintRequirement,
  useSprints,
} from './queries';
import { PROJECT_ID, SPRINT_ID, callsTo, makeRequirement, makeSprint, mockApi, testQueryClient } from './testApi';

const listPath = `/api/v1/projects/${PROJECT_ID}/sprints`;

function wrapperFor(queryClient = testQueryClient()) {
  return {
    queryClient,
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  };
}

describe('sprint query keys', () => {
  it('keeps the sprint list under the project key, where streams B and D read it', () => {
    expect(sprintsKey(PROJECT_ID)).toEqual([...projectKey(PROJECT_ID), 'sprints']);
    expect(sprintsKey(PROJECT_ID)).toEqual(['projects', PROJECT_ID, 'sprints']);
  });

  it('nests one sprint and its requirements under the list key', () => {
    expect(sprintKey(PROJECT_ID, SPRINT_ID)).toEqual(['projects', PROJECT_ID, 'sprints', SPRINT_ID]);
    expect(sprintRequirementsKey(PROJECT_ID, SPRINT_ID)).toEqual([
      'projects',
      PROJECT_ID,
      'sprints',
      SPRINT_ID,
      'requirements',
    ]);
    expect(sprintBoardKey(PROJECT_ID, SPRINT_ID)).toEqual(['projects', PROJECT_ID, 'sprints', SPRINT_ID, 'board']);
  });
});

describe('selectActiveSprint', () => {
  const planned = makeSprint({ id: '00000000-0000-4000-8000-000000000001', state: 'planned' });
  const active = makeSprint({ id: '00000000-0000-4000-8000-000000000002', state: 'active' });
  const completed = makeSprint({ id: '00000000-0000-4000-8000-000000000003', state: 'completed' });

  it.each([
    ['no sprints', [], null],
    ['only planned and completed sprints', [planned, completed], null],
    ['one active sprint among others', [planned, active, completed], active],
  ])('with %s', (_case, sprints, expected) => {
    expect(selectActiveSprint(sprints)).toEqual(expected);
  });
});

describe('isMissingApiRoute', () => {
  it.each([
    ['the server catch-all 404', new ApiRequestError(404, 'NOT_FOUND', 'No API route for GET /api/v1/x'), true],
    ['a missing record', new ApiRequestError(404, 'NOT_FOUND', 'Project not found'), false],
    ['a server error', new ApiRequestError(500, 'INTERNAL_ERROR', 'No API route for GET /api/v1/x'), false],
    ['a network error', new ApiRequestError(0, 'NETWORK_ERROR', 'Failed to fetch'), false],
    ['a plain error', new Error('No API route for GET /api/v1/x'), false],
  ])('%s → %s', (_case, error, expected) => {
    expect(isMissingApiRoute(error)).toBe(expected);
  });
});

describe('completionWarning (E14)', () => {
  it.each([
    ['statuses could not be loaded', undefined, 'could not be loaded, so some requirements may not be verified'],
    ['an empty sprint', [], 'This sprint has no requirements.'],
    [
      'all verified',
      [makeRequirement(1, { status: 'verified' }), makeRequirement(2, { status: 'verified' })],
      'All 2 requirements are verified.',
    ],
    [
      'one unverified',
      [makeRequirement(1, { status: 'verified' }), makeRequirement(2, { status: 'failed' })],
      '1 of 2 requirements is not verified.',
    ],
    [
      'several unverified',
      [makeRequirement(1, { status: 'waiting' }), makeRequirement(2, { status: 'no_tests' })],
      '2 of 2 requirements are not verified.',
    ],
    [
      'an archived requirement that does not count',
      [
        makeRequirement(1, { status: 'verified' }),
        makeRequirement(2, { status: 'failed', archivedAt: '2026-12-19T11:00:00.000Z' }),
      ],
      'The requirement is verified.',
    ],
  ])('with %s', (_case, requirements, expected) => {
    expect(completionWarning(requirements)).toContain(expected);
  });
});

describe('sprint hooks', () => {
  it('useActiveSprint and useSprints share one request and one cache entry', async () => {
    const active = makeSprint({ state: 'active' });
    const api = mockApi([
      { method: 'GET', path: listPath, body: [makeSprint({ id: '00000000-0000-4000-8000-000000000009' }), active] },
    ]);
    const { wrapper, queryClient } = wrapperFor();

    const { result } = renderHook(() => ({ list: useSprints(PROJECT_ID), active: useActiveSprint(PROJECT_ID) }), {
      wrapper,
    });

    await waitFor(() => expect(result.current.active.data).toEqual(active));
    expect(result.current.list.data).toHaveLength(2);
    expect(callsTo(api, 'GET', listPath)).toHaveLength(1);
    expect(queryClient.getQueryData(sprintsKey(PROJECT_ID))).toHaveLength(2);
  });

  it('useActiveSprint returns null when no sprint is active and can wait until enabled', async () => {
    const api = mockApi([{ method: 'GET', path: listPath, body: [makeSprint()] }]);
    const { wrapper } = wrapperFor();

    const { result, rerender } = renderHook(({ enabled }) => useActiveSprint(PROJECT_ID, { enabled }), {
      wrapper,
      initialProps: { enabled: false },
    });
    expect(callsTo(api, 'GET', listPath)).toHaveLength(0);

    rerender({ enabled: true });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it('refreshes the project after a sprint write', async () => {
    const requirementId = makeRequirement(1).id;
    let listCalls = 0;
    mockApi([
      {
        method: 'GET',
        path: listPath,
        body: () => {
          listCalls += 1;
          return [makeSprint()];
        },
      },
      { method: 'PUT', path: `/api/v1/sprints/${SPRINT_ID}/requirements/${requirementId}`, status: 204 },
    ]);
    const { wrapper } = wrapperFor();

    const { result } = renderHook(
      () => ({ list: useSprints(PROJECT_ID), add: useAddSprintRequirement(PROJECT_ID, SPRINT_ID) }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    expect(listCalls).toBe(1);

    await act(() => result.current.add.mutateAsync(requirementId));
    // invalidateProject marks the list stale through both project keys, so it is fetched again (at least once).
    await waitFor(() => expect(listCalls).toBeGreaterThan(1));
  });
});
