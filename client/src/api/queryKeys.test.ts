import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { invalidateProject, invalidateProjects, projectKey, projectsKey } from './queryKeys';

describe('query keys', () => {
  it('uses the agreed project prefix', () => {
    expect(projectsKey).toEqual(['projects']);
    expect(projectKey('project-1')).toEqual(['projects', 'project-1']);
  });

  it('invalidates project and project-list queries', async () => {
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();

    await invalidateProject(queryClient, 'project-1');

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['projects', 'project-1'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['projects'] });
  });

  it('invalidates project-list queries for creates', async () => {
    const queryClient = new QueryClient();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();

    await invalidateProjects(queryClient);

    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['projects'] });
  });
});
