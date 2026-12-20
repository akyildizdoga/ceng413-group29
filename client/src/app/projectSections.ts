import { useSearchParams } from 'react-router';

export const projectSections = [
  { id: 'dashboard', label: 'Dashboard', group: 'Planning' },
  { id: 'epics', label: 'Epics', group: 'Planning' },
  { id: 'requirements', label: 'Requirements', group: 'Planning' },
  { id: 'sprints', label: 'Sprints', group: 'Planning' },
  { id: 'test-cases', label: 'Test cases', group: 'Quality' },
  { id: 'traceability', label: 'Traceability', group: 'Quality' },
  { id: 'settings', label: 'Settings', group: 'Settings' },
] as const;

export function useSelectedSection() {
  const [params] = useSearchParams();
  return projectSections.find((section) => section.id === params.get('section'));
}

export function projectPath(projectId: string, section: (typeof projectSections)[number]['id'] = 'dashboard') {
  return `/projects/${encodeURIComponent(projectId)}${section === 'dashboard' ? '' : '/' + section}`;
}

export function useCreateForm() {
  const [params, setParams] = useSearchParams();
  const open = params.get('create') === '1';
  function setOpen(value: boolean) {
    const next = new URLSearchParams(params);
    if (value) next.set('create', '1');
    else next.delete('create');
    setParams(next, { replace: true });
  }
  return [open, setOpen] as const;
}
