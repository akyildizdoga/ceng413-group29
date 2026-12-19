import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  acceptanceCriterionInputSchema,
  acceptanceCriterionSchema,
  createRequirementSchema,
  requirementFilterSchema,
  requirementSchema,
  requirementWithStatusSchema,
  sprintSchema,
  testCaseWithStatusSchema,
  updateRequirementSchema,
  type AcceptanceCriterionInput,
  type CreateRequirementInput,
  type RequirementFilter,
  type UpdateRequirementInput,
} from '@ripple/shared';
import { apiGet, apiSend } from '../../api/http';
import { useStatusQuery } from '../../api/useStatusQuery';
import { invalidateProject, projectKey } from '../../api/queryKeys';

const emptySchema = z.undefined();

function filterQuery(filter: RequirementFilter): string {
  const params = new URLSearchParams();
  if (filter.epicId) params.set('epicId', filter.epicId);
  if (filter.status) params.set('status', filter.status);
  if (filter.priority) params.set('priority', filter.priority);
  if (filter.sprintId) params.set('sprintId', filter.sprintId);
  if (filter.q) params.set('q', filter.q);
  if (filter.includeArchived) params.set('includeArchived', 'true');
  const query = params.toString();
  return query ? `?${query}` : '';
}

export function requirementsQuery(projectId: string, filter: RequirementFilter) {
  return {
    queryKey: [...projectKey(projectId), 'requirements', filter],
    queryFn: () =>
      apiGet(`/api/v1/projects/${projectId}/requirements${filterQuery(filter)}`, requirementWithStatusSchema.array()),
    enabled: Boolean(projectId),
  };
}

export function linkedTestCountQuery(projectId: string, requirementId: string) {
  return {
    queryKey: [...projectKey(projectId), 'requirements', requirementId, 'linked-test-count'],
    queryFn: async () =>
      (await apiGet(`/api/v1/requirements/${requirementId}/tests`, testCaseWithStatusSchema.array())).length,
    staleTime: 30_000,
  };
}

export function useRequirements(projectId: string, filter: RequirementFilter) {
  return useStatusQuery(requirementsQuery(projectId, filter));
}

export function useRequirement(projectId: string, requirementId: string) {
  return useStatusQuery({
    queryKey: [...projectKey(projectId), 'requirements', requirementId],
    queryFn: () => apiGet(`/api/v1/requirements/${requirementId}`, requirementWithStatusSchema),
    enabled: Boolean(projectId && requirementId),
  });
}

export function sprintsQuery(projectId: string) {
  return {
    queryKey: [...projectKey(projectId), 'sprints'],
    queryFn: () => apiGet(`/api/v1/projects/${projectId}/sprints`, sprintSchema.array()),
    enabled: Boolean(projectId),
  };
}

export function useSprintsForFilter(projectId: string) {
  return useQuery(sprintsQuery(projectId));
}

export function useAssignSprint(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ sprintId, requirementId }: { sprintId: string; requirementId: string }) =>
      apiSend('PUT', `/api/v1/sprints/${sprintId}/requirements/${requirementId}`, undefined, emptySchema),
    onSuccess: () => invalidateProject(client, projectId),
  });
}

export function sprintMembersQuery(projectId: string, sprintId: string) {
  return {
    queryKey: [...projectKey(projectId), 'sprints', sprintId, 'requirements'],
    queryFn: () => apiGet(`/api/v1/sprints/${sprintId}/requirements`, requirementWithStatusSchema.array()),
    staleTime: 30000,
  };
}

export function useCreateRequirement(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Requirement created' },
    mutationFn: (input: CreateRequirementInput) =>
      apiSend('POST', `/api/v1/projects/${projectId}/requirements`, input, requirementSchema),
    onSuccess: async () => invalidateProject(queryClient, projectId),
  });
}

export function useUpdateRequirement(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Requirement updated' },
    mutationFn: ({ requirementId, input }: { requirementId: string; input: UpdateRequirementInput }) =>
      apiSend('PATCH', `/api/v1/requirements/${requirementId}`, input, requirementSchema),
    onSuccess: async () => invalidateProject(queryClient, projectId),
  });
}

export function useArchiveRequirement(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Requirement archived' },
    mutationFn: (requirementId: string) =>
      apiSend('POST', `/api/v1/requirements/${requirementId}/archive`, undefined, requirementSchema),
    onSuccess: async () => invalidateProject(queryClient, projectId),
  });
}

export function useUnarchiveRequirement(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Requirement restored' },
    mutationFn: (requirementId: string) =>
      apiSend('POST', `/api/v1/requirements/${requirementId}/unarchive`, undefined, requirementSchema),
    onSuccess: async () => invalidateProject(queryClient, projectId),
  });
}

export function useCriteria(projectId: string, requirementId: string) {
  return useQuery({
    queryKey: [...projectKey(projectId), 'requirements', requirementId, 'criteria'],
    queryFn: () => apiGet(`/api/v1/requirements/${requirementId}/criteria`, acceptanceCriterionSchema.array()),
    enabled: Boolean(projectId && requirementId),
  });
}

export function useCreateCriterion(projectId: string, requirementId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Criterion added' },
    mutationFn: (input: AcceptanceCriterionInput) =>
      apiSend('POST', `/api/v1/requirements/${requirementId}/criteria`, input, acceptanceCriterionSchema),
    onSuccess: async () => invalidateProject(queryClient, projectId),
  });
}

export function useUpdateCriterion(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Criterion updated' },
    mutationFn: ({ criterionId, input }: { criterionId: string; input: AcceptanceCriterionInput }) =>
      apiSend('PATCH', `/api/v1/criteria/${criterionId}`, input, acceptanceCriterionSchema),
    onSuccess: async () => invalidateProject(queryClient, projectId),
  });
}

export function useDeleteCriterion(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Criterion deleted' },
    mutationFn: (criterionId: string) => apiSend('DELETE', `/api/v1/criteria/${criterionId}`, undefined, emptySchema),
    onSuccess: async () => invalidateProject(queryClient, projectId),
  });
}

export function useReorderCriteria(projectId: string, requirementId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Criteria order saved' },
    mutationFn: (ids: string[]) =>
      apiSend('PUT', `/api/v1/requirements/${requirementId}/criteria/order`, { ids }, emptySchema),
    onSuccess: async () => invalidateProject(queryClient, projectId),
  });
}

export const requirementInputSchemas = {
  create: createRequirementSchema,
  update: updateRequirementSchema,
  filter: requirementFilterSchema,
  criterion: acceptanceCriterionInputSchema,
};
