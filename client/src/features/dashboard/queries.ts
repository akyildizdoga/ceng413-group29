import { testCaseWithStatusSchema } from '@ripple/shared';
import { apiGet } from '../../api/http';
import { projectKey } from '../../api/queryKeys';

/** Active test cases and their server-derived status for dashboard summaries. */
export function dashboardTestCasesQuery(projectId: string) {
  return {
    queryKey: [...projectKey(projectId), 'dashboard', 'test-cases'] as const,
    queryFn: () => apiGet(`/api/v1/projects/${projectId}/test-cases`, testCaseWithStatusSchema.array()),
  };
}
