import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createEpicSchema,
  epicSchema,
  updateEpicSchema,
  type CreateEpicInput,
  type UpdateEpicInput,
} from '@ripple/shared';
import { apiGet, apiSend } from '../../api/http';
import { invalidateProject, projectKey } from '../../api/queryKeys';

const emptySchema = { parse: () => undefined };

export function epicsQuery(projectId: string, includeArchived: boolean) {
  return {
    queryKey: [...projectKey(projectId), 'epics', { includeArchived }],
    queryFn: () =>
      apiGet(
        `/api/v1/projects/${projectId}/epics${includeArchived ? '?includeArchived=true' : ''}`,
        epicSchema.array(),
      ),
    enabled: Boolean(projectId),
  };
}
export function useEpics(projectId: string, includeArchived: boolean) {
  return useQuery(epicsQuery(projectId, includeArchived));
}

export function useCreateEpic(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Epic created' },
    mutationFn: (input: CreateEpicInput) => apiSend('POST', `/api/v1/projects/${projectId}/epics`, input, epicSchema),
    onSuccess: async () => invalidateProject(queryClient, projectId),
  });
}

export function useUpdateEpic(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Epic updated' },
    mutationFn: ({ epicId, input }: { epicId: string; input: UpdateEpicInput }) =>
      apiSend('PATCH', `/api/v1/epics/${epicId}`, input, epicSchema),
    onSuccess: async () => invalidateProject(queryClient, projectId),
  });
}

export function useArchiveEpic(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Epic archived' },
    mutationFn: (epicId: string) => apiSend('POST', `/api/v1/epics/${epicId}/archive`, undefined, epicSchema),
    onSuccess: async () => invalidateProject(queryClient, projectId),
  });
}

export function useUnarchiveEpic(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Epic restored' },
    mutationFn: (epicId: string) => apiSend('POST', `/api/v1/epics/${epicId}/unarchive`, undefined, epicSchema),
    onSuccess: async () => invalidateProject(queryClient, projectId),
  });
}

export function useReorderEpics(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Epic order saved' },
    mutationFn: (ids: string[]) => apiSend('PUT', `/api/v1/projects/${projectId}/epics/order`, { ids }, emptySchema),
    onSuccess: async () => invalidateProject(queryClient, projectId),
  });
}

export const epicInputSchemas = {
  create: createEpicSchema,
  update: updateEpicSchema,
};
