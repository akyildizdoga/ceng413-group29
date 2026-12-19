import type { QueryClient } from '@tanstack/react-query';
import {
  sprintSchema,
  testRunDetailSchema,
  testRunSchema,
  type RecordStepResultInput,
  type Sprint,
  type StartRunInput,
  type TestRunDetail,
} from '@ripple/shared';
import { apiGet, apiSend } from '../../api/http';
import { invalidateProject, projectKey } from '../../api/queryKeys';

// Queries and writes for test runs (FR-18, FR-19). Owner: stream D.
// Every key sits under projectKey(projectId), so invalidateProject refreshes runs and statuses together.

export const runKey = (projectId: string, runId: string) => [...projectKey(projectId), 'runs', runId] as const;

export const testCaseRunsKey = (projectId: string, testCaseId: string) =>
  [...projectKey(projectId), 'test-cases', testCaseId, 'runs'] as const;

const activeSprintKey = (projectId: string) => [...projectKey(projectId), 'runs', 'active-sprint'] as const;

export function runQuery(projectId: string, runId: string) {
  return {
    queryKey: runKey(projectId, runId),
    queryFn: () => apiGet(`/api/v1/runs/${runId}`, testRunDetailSchema),
  };
}

export function testCaseRunsQuery(projectId: string, testCaseId: string) {
  return {
    queryKey: testCaseRunsKey(projectId, testCaseId),
    queryFn: () => apiGet(`/api/v1/test-cases/${testCaseId}/runs`, testRunSchema.array()),
  };
}

/**
 * The project's Active sprint, or null (a run may be tagged with it, Q7). Reads Stream A's sprint list
 * endpoint directly: no shared sprint-list hook exists yet; switch to it when Stream A adds one.
 */
export function activeSprintQuery(projectId: string) {
  return {
    queryKey: activeSprintKey(projectId),
    queryFn: async (): Promise<Sprint | null> => {
      const sprints = await apiGet(`/api/v1/projects/${projectId}/sprints`, sprintSchema.array());
      return sprints.find((sprint) => sprint.state === 'active') ?? null;
    },
  };
}

export const startRun = (testCaseId: string, input: StartRunInput) =>
  apiSend('POST', `/api/v1/test-cases/${testCaseId}/runs`, input, testRunDetailSchema);

export const recordStep = (runId: string, position: number, input: RecordStepResultInput) =>
  apiSend('PUT', `/api/v1/runs/${runId}/steps/${position}`, input, testRunDetailSchema);

export const finishRun = (runId: string, action: 'complete' | 'abort') =>
  apiSend('POST', `/api/v1/runs/${runId}/${action}`, undefined, testRunDetailSchema);

/** After a successful write: show the returned run at once, then refresh everything in the project. */
export async function afterRunWrite(queryClient: QueryClient, run: TestRunDetail): Promise<void> {
  queryClient.setQueryData(runKey(run.projectId, run.id), run);
  await invalidateProject(queryClient, run.projectId);
}
