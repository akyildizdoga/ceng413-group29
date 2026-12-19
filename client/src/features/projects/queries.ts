import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createProjectSchema,
  projectSchema,
  updateProjectSchema,
  type CreateProjectInput,
  type UpdateProjectInput,
} from '@ripple/shared';
import { apiGet, apiSend } from '../../api/http';
import { invalidateProject, invalidateProjects, projectKey, projectsKey } from '../../api/queryKeys';

export function useProjects(includeArchived: boolean) {
  return useQuery({
    queryKey: [...projectsKey, { includeArchived }],
    queryFn: () => apiGet(`/api/v1/projects${includeArchived ? '?includeArchived=true' : ''}`, projectSchema.array()),
  });
}

export function useProject(projectId: string) {
  return useQuery({
    queryKey: projectKey(projectId),
    queryFn: () => apiGet(`/api/v1/projects/${projectId}`, projectSchema),
    enabled: Boolean(projectId),
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateProjectInput) => apiSend('POST', '/api/v1/projects', input, projectSchema),
    onSuccess: async () => invalidateProjects(queryClient),
  });
}

export function useUpdateProject(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProjectInput) => apiSend('PATCH', `/api/v1/projects/${projectId}`, input, projectSchema),
    onSuccess: async () => invalidateProject(queryClient, projectId),
  });
}

export function useArchiveProject(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiSend('POST', `/api/v1/projects/${projectId}/archive`, undefined, projectSchema),
    onSuccess: async () => invalidateProject(queryClient, projectId),
  });
}

export function useUnarchiveProject(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiSend('POST', `/api/v1/projects/${projectId}/unarchive`, undefined, projectSchema),
    onSuccess: async () => invalidateProject(queryClient, projectId),
  });
}

export const projectInputSchemas = {
  create: createProjectSchema,
  update: updateProjectSchema,
};
