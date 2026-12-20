import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  requirementWithStatusSchema,
  sprintBoardSchema,
  sprintSchema,
  type CreateSprintInput,
  type Sprint,
  type UpdateSprintInput,
} from '@ripple/shared';
import { ApiRequestError, apiGet, apiSend } from '../../api/http';
import { invalidateProject, projectKey } from '../../api/queryKeys';
import { useStatusQuery } from '../../api/useStatusQuery';

// Sprint reads and writes (FR-14 - FR-17). Owner: stream A.
// Every key sits under projectKey(projectId), so invalidateProject refreshes sprints, memberships and
// statuses together. Other streams: read the sprint list through sprintsQuery / useSprints /
// useActiveSprint instead of calling the endpoint themselves, so one cache entry serves everyone.

/** The project's sprint list. Same key stream B's requirement filter already uses. */
export const sprintsKey = (projectId: string) => [...projectKey(projectId), 'sprints'] as const;

export const sprintKey = (projectId: string, sprintId: string) => [...sprintsKey(projectId), sprintId] as const;

export const sprintRequirementsKey = (projectId: string, sprintId: string) =>
  [...sprintKey(projectId, sprintId), 'requirements'] as const;

export const sprintBoardKey = (projectId: string, sprintId: string) =>
  [...sprintKey(projectId, sprintId), 'board'] as const;

/** Requirements offered by the "add requirement" picker (stream B's list endpoint, archived excluded). */
export const requirementCandidatesKey = (projectId: string) =>
  [...projectKey(projectId), 'requirements', 'sprint-candidates'] as const;

/** Query options for GET /projects/:projectId/sprints: usable with useQuery, useStatusQuery or prefetching. */
export function sprintsQuery(projectId: string) {
  return {
    queryKey: sprintsKey(projectId),
    queryFn: () => apiGet(`/api/v1/projects/${projectId}/sprints`, sprintSchema.array()),
  };
}

/** The project's Active sprint, or null. At most one exists (E13). */
export function selectActiveSprint(sprints: readonly Sprint[]): Sprint | null {
  return sprints.find((sprint) => sprint.state === 'active') ?? null;
}

export function useSprints(projectId: string) {
  return useQuery({ ...sprintsQuery(projectId), enabled: Boolean(projectId) });
}

/** The Active sprint (or null) from the shared sprint list; e.g. to tag a new test run with it. */
export function useActiveSprint(projectId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    ...sprintsQuery(projectId),
    select: selectActiveSprint,
    enabled: Boolean(projectId) && (options.enabled ?? true),
  });
}

export function useSprint(projectId: string, sprintId: string) {
  return useQuery({
    queryKey: sprintKey(projectId, sprintId),
    queryFn: () => apiGet(`/api/v1/sprints/${sprintId}`, sprintSchema),
    enabled: Boolean(projectId && sprintId),
  });
}

/** Current sprint board data; status and health update with the shared five-second polling hook. */
export function sprintBoardQuery(projectId: string, sprintId: string) {
  return {
    queryKey: sprintBoardKey(projectId, sprintId),
    queryFn: () => apiGet(`/api/v1/sprints/${sprintId}/board`, sprintBoardSchema),
  };
}

export function useSprintBoard(projectId: string, sprintId: string) {
  return useStatusQuery({ ...sprintBoardQuery(projectId, sprintId), enabled: Boolean(projectId && sprintId) });
}

/** Query options for a sprint's requirements; reusable with useQueries and the status-polling hook. */
export function sprintRequirementsQuery(projectId: string, sprintId: string) {
  return {
    queryKey: sprintRequirementsKey(projectId, sprintId),
    queryFn: () => apiGet(`/api/v1/sprints/${sprintId}/requirements`, requirementWithStatusSchema.array()),
    enabled: Boolean(projectId && sprintId),
    staleTime: 30_000,
  };
}

/** The sprint's requirements with their current derived status; polls while the tab is visible. */
export function useSprintRequirements(projectId: string, sprintId: string) {
  return useStatusQuery(sprintRequirementsQuery(projectId, sprintId));
}

/**
 * True when the server has no route for the request at all (its catch-all 404), as opposed to a 404 for
 * a missing record such as "Project not found". Lets the picker degrade while stream B's requirement
 * list endpoint is not deployed yet; every other error is shown as usual.
 */
export function isMissingApiRoute(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    error.status === 404 &&
    error.code === 'NOT_FOUND' &&
    error.message.startsWith('No API route for ')
  );
}

export function useRequirementCandidates(projectId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: requirementCandidatesKey(projectId),
    queryFn: () => apiGet(`/api/v1/projects/${projectId}/requirements`, requirementWithStatusSchema.array()),
    enabled: Boolean(projectId) && (options.enabled ?? true),
    retry: (failureCount, error) => !isMissingApiRoute(error) && failureCount < 1,
  });
}

/** 204 responses: http.ts reads an empty body as undefined. */
const noContent = { parse: (): void => undefined };

export const createSprint = (projectId: string, input: CreateSprintInput) =>
  apiSend('POST', `/api/v1/projects/${projectId}/sprints`, input, sprintSchema);

export const updateSprint = (sprintId: string, input: UpdateSprintInput) =>
  apiSend('PATCH', `/api/v1/sprints/${sprintId}`, input, sprintSchema);

export const deleteSprint = (sprintId: string) =>
  apiSend('DELETE', `/api/v1/sprints/${sprintId}`, undefined, noContent);

export const startSprint = (sprintId: string) =>
  apiSend('POST', `/api/v1/sprints/${sprintId}/start`, undefined, sprintSchema);

export const completeSprint = (sprintId: string) =>
  apiSend('POST', `/api/v1/sprints/${sprintId}/complete`, undefined, sprintSchema);

export const addSprintRequirement = (sprintId: string, requirementId: string) =>
  apiSend('PUT', `/api/v1/sprints/${sprintId}/requirements/${requirementId}`, undefined, noContent);

export const removeSprintRequirement = (sprintId: string, requirementId: string) =>
  apiSend('DELETE', `/api/v1/sprints/${sprintId}/requirements/${requirementId}`, undefined, noContent);

/** A sprint write that refreshes the whole project afterwards (sprints, memberships, statuses). */
function useProjectWrite<TInput, TResult>(projectId: string, write: (input: TInput) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: () => invalidateProject(queryClient, projectId),
  });
}

export const useCreateSprint = (projectId: string) =>
  useProjectWrite(projectId, (input: CreateSprintInput) => createSprint(projectId, input));

export const useUpdateSprint = (projectId: string, sprintId: string) =>
  useProjectWrite(projectId, (input: UpdateSprintInput) => updateSprint(sprintId, input));

/**
 * Deletes a Planned sprint. `onDeleted` runs before the refresh (e.g. to leave the deleted sprint's page),
 * and the deleted sprint's own queries are dropped instead of re-fetched into a 404.
 */
export function useDeleteSprint(projectId: string, sprintId: string, onDeleted?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => deleteSprint(sprintId),
    onSuccess: async () => {
      onDeleted?.();
      queryClient.removeQueries({ queryKey: sprintKey(projectId, sprintId) });
      await invalidateProject(queryClient, projectId);
    },
  });
}

export const useStartSprint = (projectId: string, sprintId: string) =>
  useProjectWrite(projectId, () => startSprint(sprintId));

export const useCompleteSprint = (projectId: string, sprintId: string) =>
  useProjectWrite(projectId, () => completeSprint(sprintId));

export const useAddSprintRequirement = (projectId: string, sprintId: string) =>
  useProjectWrite(projectId, (requirementId: string) => addSprintRequirement(sprintId, requirementId));

export const useRemoveSprintRequirement = (projectId: string, sprintId: string) =>
  useProjectWrite(projectId, (requirementId: string) => removeSprintRequirement(sprintId, requirementId));
