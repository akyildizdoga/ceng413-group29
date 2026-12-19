import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { APP_NAME, appInfoSchema } from '@ripple/shared';
import { Link, NavLink, Outlet, useParams } from 'react-router';
import { apiGet } from '../api/http';
import { Button } from '../components/ui/Button';

import { projectPath, projectSections, useSelectedSection } from './projectSections';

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

function MoonIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d="M20 15.4A8.5 8.5 0 0 1 8.6 4a8.5 8.5 0 1 0 11.4 11.4Z" />
    </svg>
  );
}

function SunIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.66 6.34l1.41-1.41" />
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

const icons = {
  dashboard: GridIcon,
  epics: LayersIcon,
  requirements: DocumentIcon,
  sprints: CalendarIcon,
  'test-cases': TestCaseIcon,
  settings: SettingsIcon,
};

function navStyle(active: boolean) {
  return `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${active ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'}`;
}

function ProjectNavigation({ onNavigate }: { onNavigate: () => void }) {
  const { projectId } = useParams();
  const selected = useSelectedSection();
  return (
    <>
      <Link
        to="/"
        className={navStyle(!projectId && !selected)}
        aria-current={!projectId && !selected ? 'page' : undefined}
        onClick={onNavigate}
      >
        <ProjectsIcon />
        All projects
      </Link>
      <nav aria-label="Project navigation">
        {(['Planning', 'Quality', 'Settings'] as const).map((group) => (
          <div key={group} className="mt-4 space-y-1 border-t border-slate-100 pt-4">
            {group !== 'Settings' && (
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">{group}</p>
            )}
            {projectSections
              .filter((item) => item.group === group)
              .map(({ id, label }) => {
                const Icon = icons[id];
                const content = (
                  <>
                    <Icon />
                    {label}
                  </>
                );
                return projectId ? (
                  <NavLink
                    key={id}
                    to={projectPath(projectId, id)}
                    end={id === 'dashboard'}
                    onClick={onNavigate}
                    className={({ isActive }) => navStyle(isActive)}
                  >
                    {content}
                  </NavLink>
                ) : (
                  <Link
                    key={id}
                    to={'/?section=' + id}
                    aria-current={selected?.id === id ? 'page' : undefined}
                    className={navStyle(selected?.id === id)}
                    onClick={onNavigate}
                  >
                    {content}
                  </Link>
                );
              })}
          </div>
        ))}
      </nav>
    </>
  );
}

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('ripple-theme');
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)').matches : false;
  });
  const meta = useQuery({
    queryKey: ['meta'],
    queryFn: () => apiGet('/api/v1/meta', appInfoSchema),
    staleTime: 30_000,
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  const toggleTheme = () => {
    setDarkMode((current) => {
      const next = !current;
      localStorage.setItem('ripple-theme', next ? 'dark' : 'light');
      document.documentElement.classList.toggle('dark', next);
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="relative flex h-14 items-center border-b border-slate-200 bg-white px-5 dark:border-slate-800 dark:bg-slate-950">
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
        <NavLink to="/" onClick={() => setMobileOpen(false)} className="flex items-center gap-3">
          <RippleMark />
          <span className="text-lg font-bold tracking-tight">{APP_NAME}</span>
        </NavLink>
      </header>

      <div className="min-h-[calc(100vh-3.5rem)] lg:flex">
        <aside
          className={`${mobileOpen ? 'block' : 'hidden'} shrink-0 border-b border-slate-200 bg-white p-4 lg:flex lg:w-56 lg:flex-col lg:border-r lg:border-b-0 dark:border-slate-800 dark:bg-slate-950`}
        >
          <ProjectNavigation onNavigate={() => setMobileOpen(false)} />
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleTheme}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="mt-auto w-full justify-start gap-3 text-slate-600 dark:text-slate-300"
          >
            {darkMode ? <SunIcon /> : <MoonIcon />}
            {darkMode ? 'Light mode' : 'Dark mode'}
          </Button>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <Outlet />
          <footer className="mx-auto w-full max-w-[920px] border-t border-slate-200 bg-white px-5 py-4 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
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
