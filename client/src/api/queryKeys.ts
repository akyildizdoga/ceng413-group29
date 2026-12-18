import type { QueryClient } from '@tanstack/react-query';

export const projectsKey = ['projects'] as const;

export function projectKey(projectId: string) {
  return [...projectsKey, projectId] as const;
}

export async function invalidateProject(queryClient: QueryClient, projectId: string): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: projectKey(projectId) }),
    queryClient.invalidateQueries({ queryKey: projectsKey }),
  ]);
}

export async function invalidateProjects(queryClient: QueryClient): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: projectsKey });
}
