import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  requirementWithStatusSchema,
  testCaseSchema,
  testCaseWithStatusSchema,
  testStepSchema,
  type CopyTestCaseInput,
  type CreateTestCaseInput,
  type CreateTestStepInput,
  type UpdateTestCaseInput,
  type UpdateTestStepInput,
} from '@ripple/shared';
import { apiGet, apiSend } from '../../api/http';
import { invalidateProject, projectKey } from '../../api/queryKeys';
import { useStatusQuery } from '../../api/useStatusQuery';

const emptySchema = z.undefined();

export function testCasesQuery(projectId: string, includeArchived: boolean) {
  return {
    queryKey: [...projectKey(projectId), 'test-cases', { includeArchived }],
    queryFn: () =>
      apiGet(
        `/api/v1/projects/${projectId}/test-cases${includeArchived ? '?includeArchived=true' : ''}`,
        testCaseWithStatusSchema.array(),
      ),
    enabled: Boolean(projectId),
  };
}

export function testCaseQuery(projectId: string, testCaseId: string) {
  return {
    queryKey: [...projectKey(projectId), 'test-cases', testCaseId],
    queryFn: () => apiGet(`/api/v1/test-cases/${testCaseId}`, testCaseWithStatusSchema),
    enabled: Boolean(testCaseId),
  };
}

export function testStepsQuery(projectId: string, testCaseId: string) {
  return {
    queryKey: [...projectKey(projectId), 'test-cases', testCaseId, 'steps'],
    queryFn: () => apiGet(`/api/v1/test-cases/${testCaseId}/steps`, testStepSchema.array()),
    enabled: Boolean(testCaseId),
  };
}

export function requirementTestsQuery(projectId: string, requirementId: string) {
  return {
    queryKey: [...projectKey(projectId), 'requirements', requirementId, 'tests'],
    queryFn: () => apiGet(`/api/v1/requirements/${requirementId}/tests`, testCaseWithStatusSchema.array()),
    enabled: Boolean(requirementId),
  };
}

export function testCaseRequirementsQuery(projectId: string, testCaseId: string) {
  return {
    queryKey: [...projectKey(projectId), 'test-cases', testCaseId, 'requirements'],
    queryFn: () => apiGet(`/api/v1/test-cases/${testCaseId}/requirements`, requirementWithStatusSchema.array()),
    enabled: Boolean(testCaseId),
  };
}

export function useTestCases(projectId: string, includeArchived: boolean) {
  return useStatusQuery(testCasesQuery(projectId, includeArchived));
}

export function useTestCase(projectId: string, testCaseId: string) {
  return useStatusQuery(testCaseQuery(projectId, testCaseId));
}

export function useTestSteps(projectId: string, testCaseId: string) {
  return useQuery(testStepsQuery(projectId, testCaseId));
}

export function useRequirementTests(projectId: string, requirementId: string) {
  return useStatusQuery(requirementTestsQuery(projectId, requirementId));
}

export function useTestCaseRequirements(projectId: string, testCaseId: string) {
  return useStatusQuery(testCaseRequirementsQuery(projectId, testCaseId));
}

export function useCreateTestCase(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Test case created' },
    mutationFn: (input: CreateTestCaseInput) =>
      apiSend('POST', `/api/v1/projects/${projectId}/test-cases`, input, testCaseSchema),
    onSuccess: async () => invalidateProject(client, projectId),
  });
}

export function useUpdateTestCase(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Test case updated' },
    mutationFn: ({ testCaseId, input }: { testCaseId: string; input: UpdateTestCaseInput }) =>
      apiSend('PATCH', `/api/v1/test-cases/${testCaseId}`, input, testCaseWithStatusSchema),
    onSuccess: async () => invalidateProject(client, projectId),
  });
}

export function useSetTestCaseArchived(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ testCaseId, archived }: { testCaseId: string; archived: boolean }) =>
      apiSend(
        'POST',
        `/api/v1/test-cases/${testCaseId}/${archived ? 'archive' : 'unarchive'}`,
        undefined,
        testCaseSchema,
      ),
    onSuccess: async () => invalidateProject(client, projectId),
  });
}

export function useCopyTestCase(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Test case copied' },
    mutationFn: ({ testCaseId, input }: { testCaseId: string; input: CopyTestCaseInput }) =>
      apiSend('POST', `/api/v1/test-cases/${testCaseId}/copy`, input, testCaseSchema),
    onSuccess: async () => invalidateProject(client, projectId),
  });
}

export function useCreateTestStep(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Step added' },
    mutationFn: ({ testCaseId, input }: { testCaseId: string; input: CreateTestStepInput }) =>
      apiSend('POST', `/api/v1/test-cases/${testCaseId}/steps`, input, testStepSchema),
    onSuccess: async () => invalidateProject(client, projectId),
  });
}

export function useUpdateTestStep(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Step updated' },
    mutationFn: ({ stepId, input }: { stepId: string; input: UpdateTestStepInput }) =>
      apiSend('PATCH', `/api/v1/steps/${stepId}`, input, testStepSchema),
    onSuccess: async () => invalidateProject(client, projectId),
  });
}

export function useDeleteTestStep(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Step deleted' },
    mutationFn: (stepId: string) => apiSend('DELETE', `/api/v1/steps/${stepId}`, undefined, emptySchema),
    onSuccess: async () => invalidateProject(client, projectId),
  });
}

export function useReorderTestSteps(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    meta: { successMessage: 'Step order saved' },
    mutationFn: ({ testCaseId, ids }: { testCaseId: string; ids: string[] }) =>
      apiSend('PUT', `/api/v1/test-cases/${testCaseId}/steps/order`, { ids }, emptySchema),
    onSuccess: async () => invalidateProject(client, projectId),
  });
}

export function useLinkRequirementTest(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ requirementId, testCaseId }: { requirementId: string; testCaseId: string }) =>
      apiSend('PUT', `/api/v1/requirements/${requirementId}/tests/${testCaseId}`, undefined, emptySchema),
    onSuccess: async () => invalidateProject(client, projectId),
  });
}

export function useUnlinkRequirementTest(projectId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ requirementId, testCaseId }: { requirementId: string; testCaseId: string }) =>
      apiSend('DELETE', `/api/v1/requirements/${requirementId}/tests/${testCaseId}`, undefined, emptySchema),
    onSuccess: async () => invalidateProject(client, projectId),
  });
}
