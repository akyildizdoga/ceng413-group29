import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { APP_NAME, appInfoSchema } from '@ripple/shared';
import { NavLink, Outlet, useParams } from 'react-router';
import { apiGet } from '../api/http';
import { Button } from '../components/ui/Button';

type IconProps = { className?: string };

function DocumentIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v5h4" />
      <path d="M9 12h6M9 16h6" />
    </svg>
  );
}

function GridIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <rect x="4" y="4" width="5" height="5" rx="0.8" />
      <rect x="15" y="4" width="5" height="5" rx="0.8" />
      <rect x="4" y="15" width="5" height="5" rx="0.8" />
      <rect x="15" y="15" width="5" height="5" rx="0.8" />
    </svg>
  );
}

function LayersIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
      <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
    </svg>
  );
}

function CalendarIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4M17 3v4M3 10h18" />
    </svg>
  );
}

function TestCaseIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d="M9 4h11v16H9z" />
      <path d="M4 7h2M4 12h2M4 17h2M12 9h5M12 13h5M12 17h3" />
    </svg>
  );
}

function SettingsIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6l-.04.1V21h-4v-.1l-.04-.1a1.7 1.7 0 0 0-1-.6 1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1l-.1-.04H3v-4h.9l.1-.04a1.7 1.7 0 0 0 .6-1 1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6l.04-.1V3h4v.9l.04.1a1.7 1.7 0 0 0 1 .6 1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.4 9a1.7 1.7 0 0 0 .6 1l.1.04H21v4h-.9l-.1.04a1.7 1.7 0 0 0-.6 1Z" />
    </svg>
  );
}

function ProjectsIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <rect x="3" y="4" width="7" height="7" rx="1" />
      <rect x="14" y="4" width="7" height="7" rx="1" />
      <rect x="3" y="15" width="7" height="6" rx="1" />
      <rect x="14" y="15" width="7" height="6" rx="1" />
    </svg>
  );
}

function MenuIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

function RippleMark() {
  return (
    <div className="grid h-7 w-7 place-items-center rounded-full border-2 border-teal-500">
      <div className="h-3 w-3 rounded-full bg-teal-500" />
    </div>
  );
}

function ProjectNavigation({ projectId, sectioned = false }: { projectId: string; sectioned?: boolean }) {
  const links = [
    { label: 'Overview', to: `/projects/${projectId}`, icon: GridIcon, section: 'planning' },
    { label: 'Epics', to: `/projects/${projectId}/epics`, icon: LayersIcon, section: 'planning' },
    { label: 'Requirements', to: `/projects/${projectId}/requirements`, icon: DocumentIcon, section: 'planning' },
    { label: 'Sprints', to: `/projects/${projectId}/sprints`, icon: CalendarIcon, section: 'planning' },
    { label: 'Test cases', to: `/projects/${projectId}/test-cases`, icon: TestCaseIcon, section: 'quality' },
    { label: 'Settings', to: `/projects/${projectId}/settings`, icon: SettingsIcon, section: 'settings' },
  ];
  const visualItems = [
    { label: 'Tasks', icon: DocumentIcon, section: 'planning' },
    { label: 'Board', icon: GridIcon, section: 'planning' },
    { label: 'Test runs', icon: DocumentIcon, section: 'quality' },
  ];

  const linkItems = (section: 'planning' | 'quality' | 'settings') =>
    links
      .filter((link) => link.section === section)
      .map((link) => {
        const Icon = link.icon;
        return (
          <NavLink
            key={link.label}
            to={link.to}
            end={link.label === 'Overview'}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition ${
                isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`
            }
          >
            <Icon className="h-5 w-5" />
            {link.label}
          </NavLink>
        );
      });

  const visualLinkItems = (section: 'planning' | 'quality') =>
    visualItems
      .filter((item) => item.section === section)
      .map((item) => {
        const Icon = item.icon;
        return (
          <span
            key={item.label}
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-600"
          >
            <Icon className="h-5 w-5" />
            {item.label}
          </span>
        );
      });

  if (!sectioned) {
    return (
      <nav aria-label="Project navigation" className="space-y-1">
        {linkItems('planning').concat(linkItems('quality'), linkItems('settings'))}
      </nav>
    );
  }

  return (
    <nav aria-label="Project navigation" className="space-y-1">
      <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">Planning</p>
      <div className="mt-2 space-y-1">
        {linkItems('planning')}
        {visualLinkItems('planning')}
      </div>
      <p className="mt-7 px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">Quality</p>
      <div className="mt-2 space-y-1">
        {linkItems('quality')}
        {visualLinkItems('quality')}
      </div>
      <div className="mt-7 border-t border-slate-200 pt-4">{linkItems('settings')}</div>
    </nav>
  );
}

export function AppLayout() {
  const { projectId } = useParams();
  const [mobileOpen, setMobileOpen] = useState(false);
  const meta = useQuery({
    queryKey: ['meta'],
    queryFn: () => apiGet('/api/v1/meta', appInfoSchema),
    staleTime: 30_000,
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="relative flex h-14 items-center border-b border-slate-200 bg-white px-5">
        <Button
          variant="ghost"
          size="sm"
          aria-label="Open navigation"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((open) => !open)}
          className="mr-3 px-2 lg:hidden"
        >
          <MenuIcon />
        </Button>
        <NavLink to="/" className="flex items-center gap-3">
          <RippleMark />
          <span className="text-lg font-bold tracking-tight">{APP_NAME}</span>
        </NavLink>
      </header>

      {mobileOpen && (
        <div className="border-b border-slate-200 bg-white p-4 lg:hidden">
          {projectId ? (
            <ProjectNavigation projectId={projectId} />
          ) : (
            <NavLink
              to="/"
              className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              <ProjectsIcon className="h-5 w-5" />
              All projects
            </NavLink>
          )}
        </div>
      )}

      <div className="flex min-h-[calc(100vh-3.5rem)]">
        <aside className="hidden w-[200px] shrink-0 border-r border-slate-200 bg-white p-4 lg:block">
          {projectId && (
            <div>
              <ProjectNavigation projectId={projectId} sectioned />
            </div>
          )}
          <div className={projectId ? 'mt-7 border-t border-slate-200 pt-4' : ''}>
            <NavLink
              to="/"
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                  isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100'
                }`
              }
            >
              <ProjectsIcon className="h-5 w-5" />
              All projects
            </NavLink>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <Outlet />
          <footer className="mx-auto w-full max-w-[920px] border-t border-slate-200 bg-white px-5 py-4 text-xs text-slate-500">
            {meta.isLoading && <span className="text-slate-400">Checking system status…</span>}
            {meta.isError && <span className="text-amber-700">Server unreachable</span>}
            {meta.data && (
              <span className="inline-flex items-center gap-2">
                <span
                  className={`h-2 w-2 rounded-full ${meta.data.database === 'up' ? 'bg-emerald-500' : 'bg-amber-500'}`}
                  aria-hidden="true"
                />
                {meta.data.database === 'up' ? 'All systems operational' : 'Database unavailable'}
                <span className="text-slate-400">
                  · {APP_NAME} v{meta.data.version}
                </span>
              </span>
            )}
          </footer>
        </div>
      </div>
    </div>
  );
}
