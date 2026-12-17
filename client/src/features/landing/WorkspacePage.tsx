import { useEffect, useState, type Dispatch, type FormEvent, type ReactNode, type SetStateAction } from 'react';
import { APP_NAME, type AppInfo, type Priority } from '@ripple/shared';
import { fetchAppInfo } from '../../api/client';

type Status = { kind: 'loading' } | { kind: 'ok'; info: AppInfo } | { kind: 'error' };

type Page =
  | 'overview'
  | 'epics'
  | 'requirements'
  | 'requirement-detail'
  | 'sprints'
  | 'board'
  | 'tasks'
  | 'test-cases'
  | 'test-runs'
  | 'settings'
  | 'projects'
  | 'test-case-detail'
  | 'run-detail';

type EntityKind = 'project' | 'epic' | 'requirement' | 'sprint' | 'task' | 'test-case' | 'test-run';

type DialogState =
  | { kind: 'create'; entity: EntityKind }
  | { kind: 'edit-requirement' }
  | { kind: 'edit-project' }
  | { kind: 'criterion'; index?: number }
  | {
      kind: 'confirm';
      action: 'archive-requirement' | 'archive-project' | 'delete-criterion';
      index?: number;
    }
  | null;

type Project = {
  id: string;
  key: string;
  name: string;
  description: string;
  archived: boolean;
};

type Epic = {
  id: string;
  key: string;
  title: string;
  description: string;
  priority: Priority;
  archived: boolean;
};

type Requirement = {
  id: string;
  projectId: string;
  key: string;
  title: string;
  description: string;
  priority: Priority;
  epic: string;
  status: 'verified' | 'waiting' | 'failed' | 'no_tests';
  archived: boolean;
};

type Criterion = { id: string; text: string };

type Sprint = {
  id: string;
  name: string;
  goal: string;
  state: 'planned' | 'active' | 'completed';
};

type Task = {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  status: 'todo' | 'in_progress' | 'done';
};

type TestCase = {
  id: string;
  key: string;
  title: string;
  preconditions: string;
  archived: boolean;
};

type TestRun = {
  id: string;
  key: string;
  testCase: string;
  executedBy: string;
  notes: string;
  outcome: 'passed' | 'failed' | 'in_progress';
};

type IconProps = { className?: string };

const PAGES: Page[] = [
  'overview',
  'epics',
  'requirements',
  'requirement-detail',
  'sprints',
  'board',
  'tasks',
  'test-cases',
  'test-runs',
  'settings',
  'projects',
  'test-case-detail',
  'run-detail',
];

const initialProjects: Project[] = [
  {
    id: 'project-rip',
    key: 'RIP',
    name: 'Ripple Platform',
    description: 'Requirements, sprints and tests tracker.',
    archived: false,
  },
];

const initialEpics: Epic[] = [
  {
    id: 'epic-project-management',
    key: 'RIP-EP-001',
    title: 'Project management',
    description: 'Create and manage projects.',
    priority: 'high',
    archived: false,
  },
];

const initialRequirements: Requirement[] = [
  {
    id: 'req-001',
    projectId: 'project-rip',
    key: 'RIP-REQ-001',
    title: 'Create and manage projects',
    description: 'The user shall be able to create a project with a unique project key, name and description.',
    priority: 'high',
    epic: 'Project management',
    status: 'verified',
    archived: false,
  },
];

const initialCriteria: Record<string, Criterion[]> = {
  'req-001': [
    { id: 'criterion-1', text: 'Project key must be unique.' },
    { id: 'criterion-2', text: 'The new project is displayed in the project list.' },
    { id: 'criterion-3', text: 'The project key cannot be edited.' },
  ],
};

const initialSprints: Sprint[] = [
  { id: 'sprint-1', name: 'Sprint 1', goal: 'Deliver the core project flow.', state: 'active' },
];

const initialTasks: Task[] = [];

const initialTestCases: TestCase[] = [
  {
    id: 'test-case-1',
    key: 'RIP-TC-001',
    title: 'Project key validation',
    preconditions: 'A project list is available.',
    archived: false,
  },
];

const initialRuns: TestRun[] = [
  {
    id: 'run-1',
    key: 'RIP-RUN-001',
    testCase: 'Project key validation',
    executedBy: 'QA Analyst',
    notes: 'All project key scenarios passed.',
    outcome: 'passed',
  },
];

function usePersistedState<T>(key: string, initialValue: T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    const stored = window.localStorage.getItem(key);
    return stored ? (JSON.parse(stored) as T) : initialValue;
  });

  useEffect(() => {
    window.localStorage.setItem(key, JSON.stringify(value));
  }, [key, value]);

  return [value, setValue];
}

function pageFromHash(): Page {
  const hash = window.location.hash.slice(1);
  return PAGES.includes(hash as Page) ? (hash as Page) : 'requirement-detail';
}

function fieldValue(values: Record<string, string>, field: string): string {
  return values[field] ?? '';
}

function Icon({ className = 'h-5 w-5' }: IconProps) {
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

function TaskIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="m7 12 3 3 7-7" />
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

function PlayIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="m10 8 6 4-6 4V8Z" />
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

function ChevronIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

function ArrowIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M19 12H5M11 18l-6-6 6-6" />
    </svg>
  );
}

function PlusIcon({ className = 'h-4 w-4' }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function SystemStatus({ status }: { status: Status }) {
  if (status.kind === 'loading') return <span className="text-slate-400">Checking system status…</span>;
  if (status.kind === 'error') return <span className="text-amber-700">Server unreachable</span>;
  const dbUp = status.info.database === 'up';
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`h-2 w-2 rounded-full ${dbUp ? 'bg-emerald-500' : 'bg-amber-500'}`} aria-hidden="true" />
      {dbUp ? 'All systems operational' : 'Database unavailable'}
      <span className="text-slate-400">· v{status.info.version}</span>
    </span>
  );
}

function Badge({ children, tone = 'blue' }: { children: ReactNode; tone?: 'blue' | 'green' | 'amber' | 'red' }) {
  const tones = {
    blue: 'bg-blue-50 text-blue-700',
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    red: 'bg-red-50 text-red-700',
  };
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tones[tone]}`}>{children}</span>;
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-4">
        <h2 className="font-semibold text-slate-900">{title}</h2>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

function PageShell({
  title,
  subtitle,
  action,
  status,
  children,
}: {
  title: string;
  subtitle: string;
  action?: ReactNode;
  status: Status;
  children: ReactNode;
}) {
  return (
    <main className="min-w-0 flex-1 bg-slate-50">
      <div className="mx-auto max-w-6xl px-5 py-8 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">{title}</h1>
            <p className="mt-2 text-sm text-slate-500">{subtitle}</p>
          </div>
          {action}
        </div>
        <div className="mt-7">{children}</div>
        <footer className="mt-8 border-t border-slate-200 pt-5 text-xs text-slate-500">
          <SystemStatus status={status} />
        </footer>
      </div>
    </main>
  );
}

function NavItem({
  label,
  icon: NavIcon,
  active = false,
  onClick,
}: {
  label: string;
  icon: (props: IconProps) => ReactNode;
  active?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium transition ${
        active ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
      }`}
    >
      <NavIcon className="h-5 w-5" />
      {label}
    </button>
  );
}

function Sidebar({ page, onNavigate }: { page: Page; onNavigate: (page: Page) => void }) {
  const planning = [
    { label: 'Overview', page: 'overview' as Page, icon: GridIcon },
    { label: 'Epics', page: 'epics' as Page, icon: LayersIcon },
    { label: 'Requirements', page: 'requirements' as Page, icon: Icon },
    { label: 'Sprints', page: 'sprints' as Page, icon: CalendarIcon },
    { label: 'Tasks', page: 'tasks' as Page, icon: TaskIcon },
    { label: 'Board', page: 'board' as Page, icon: GridIcon },
  ];
  const quality = [
    { label: 'Test cases', page: 'test-cases' as Page, icon: TestCaseIcon },
    { label: 'Test runs', page: 'test-runs' as Page, icon: PlayIcon },
  ];
  const active = (target: Page) => page === target || (target === 'requirements' && page === 'requirement-detail');

  return (
    <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
      <nav className="p-4" aria-label="Project navigation">
        <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">Planning</p>
        <div className="mt-2 space-y-1">
          {planning.map((item) => (
            <NavItem
              key={item.label}
              label={item.label}
              icon={item.icon}
              active={active(item.page)}
              onClick={() => onNavigate(item.page)}
            />
          ))}
        </div>

        <p className="mt-7 px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">Quality</p>
        <div className="mt-2 space-y-1">
          {quality.map((item) => (
            <NavItem
              key={item.label}
              label={item.label}
              icon={item.icon}
              active={active(item.page)}
              onClick={() => onNavigate(item.page)}
            />
          ))}
        </div>

        <div className="mt-7 border-t border-slate-200 pt-4">
          <NavItem
            label="Project settings"
            icon={SettingsIcon}
            active={page === 'settings'}
            onClick={() => onNavigate('settings')}
          />
          <NavItem
            label="All projects"
            icon={ProjectsIcon}
            active={page === 'projects'}
            onClick={() => onNavigate('projects')}
          />
        </div>
      </nav>
    </aside>
  );
}

const createOptions: { entity: EntityKind; label: string }[] = [
  { entity: 'project', label: 'Project' },
  { entity: 'epic', label: 'Epic' },
  { entity: 'requirement', label: 'Requirement' },
  { entity: 'sprint', label: 'Sprint' },
  { entity: 'task', label: 'Task' },
  { entity: 'test-case', label: 'Test case' },
  { entity: 'test-run', label: 'Test run' },
];

function Topbar({
  onNavigate,
  onCreate,
}: {
  onNavigate: (page: Page) => void;
  onCreate: (entity: EntityKind) => void;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileNav = [
    { label: 'Projects', page: 'projects' as Page },
    { label: 'Requirements', page: 'requirements' as Page },
    { label: 'Overview', page: 'overview' as Page },
    { label: 'Tasks', page: 'tasks' as Page },
  ];

  return (
    <header className="relative flex h-16 items-center border-b border-slate-200 bg-white px-4 lg:px-6">
      <button
        type="button"
        aria-label="Open navigation"
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen((open) => !open)}
        className="mr-3 grid h-9 w-9 place-items-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden"
      >
        <MenuIcon />
      </button>

      <button type="button" onClick={() => onNavigate('overview')} className="flex items-center gap-3">
        <div className="grid h-9 w-9 place-items-center rounded-full border-2 border-teal-500">
          <div className="h-4 w-4 rounded-full bg-teal-500" />
        </div>
        <span className="text-xl font-extrabold tracking-tight text-slate-900">{APP_NAME}</span>
      </button>

      {mobileOpen && (
        <div className="absolute left-4 right-4 top-16 z-30 rounded-xl border border-slate-200 bg-white p-3 shadow-xl lg:hidden">
          <div className="grid gap-1">
            {mobileNav.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onNavigate(item.page);
                }}
                className="rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                {item.label}
              </button>
            ))}
            {createOptions.map((option) => (
              <button
                key={option.entity}
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onCreate(option.entity);
                }}
                className="rounded-lg px-3 py-2 text-left text-sm font-medium text-blue-700 hover:bg-blue-50"
              >
                Create {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}

type DialogField = {
  name: string;
  label: string;
  type?: 'text' | 'textarea' | 'select';
  required?: boolean;
  options?: string[];
  pattern?: string;
  maxLength?: number;
};

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="h-8 w-8 rounded-lg text-xl text-slate-400 hover:bg-slate-100"
          >
            ×
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}

function GenericFormDialog({
  title,
  fields,
  initial,
  submitLabel,
  onSubmit,
  onClose,
}: {
  title: string;
  fields: DialogField[];
  initial: Record<string, string>;
  submitLabel: string;
  onSubmit: (values: Record<string, string>) => string | null;
  onClose: () => void;
}) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState('');

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problem = onSubmit(values);
    if (problem) setError(problem);
    else onClose();
  };

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} className="p-5">
        <div className="space-y-4">
          {fields.map((field) => {
            const id = `dialog-${field.name}`;
            const sharedProps = {
              id,
              name: field.name,
              value: values[field.name] ?? '',
              required: field.required,
              maxLength: field.maxLength,
              onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
                setValues((current) => ({ ...current, [field.name]: event.target.value })),
              className:
                'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100',
            };

            return (
              <div key={field.name}>
                <label htmlFor={id} className="text-sm font-semibold text-slate-700">
                  {field.label}
                </label>
                {field.type === 'textarea' ? (
                  <textarea {...sharedProps} rows={4} />
                ) : field.type === 'select' ? (
                  <select {...sharedProps}>
                    {field.options?.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    {...sharedProps}
                    type="text"
                    pattern={field.pattern}
                    autoFocus={field.name === fields[0]?.name}
                  />
                )}
              </div>
            );
          })}
        </div>
        {error && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            {submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  );
}

const createConfigs: Record<
  EntityKind,
  { title: string; submitLabel: string; fields: DialogField[]; initial: Record<string, string> }
> = {
  project: {
    title: 'Create project',
    submitLabel: 'Create project',
    fields: [
      { name: 'key', label: 'Project key', required: true, pattern: '[A-Za-z][A-Za-z0-9]{1,9}', maxLength: 10 },
      { name: 'name', label: 'Name', required: true, maxLength: 120 },
      { name: 'description', label: 'Description', type: 'textarea', maxLength: 10000 },
    ],
    initial: { key: '', name: '', description: '' },
  },
  epic: {
    title: 'Create epic',
    submitLabel: 'Create epic',
    fields: [
      { name: 'title', label: 'Title', required: true, maxLength: 200 },
      { name: 'description', label: 'Description', type: 'textarea', maxLength: 10000 },
      { name: 'priority', label: 'Priority', type: 'select', options: ['critical', 'high', 'medium', 'low'] },
    ],
    initial: { title: '', description: '', priority: 'medium' },
  },
  requirement: {
    title: 'Create requirement',
    submitLabel: 'Create requirement',
    fields: [
      { name: 'title', label: 'Title', required: true, maxLength: 200 },
      { name: 'description', label: 'Description', type: 'textarea', maxLength: 10000 },
      { name: 'priority', label: 'Priority', type: 'select', options: ['critical', 'high', 'medium', 'low'] },
    ],
    initial: { title: '', description: '', priority: 'medium' },
  },
  sprint: {
    title: 'Create sprint',
    submitLabel: 'Create sprint',
    fields: [
      { name: 'name', label: 'Name', required: true, maxLength: 120 },
      { name: 'goal', label: 'Goal', type: 'textarea', maxLength: 10000 },
    ],
    initial: { name: '', goal: '' },
  },
  task: {
    title: 'Create task',
    submitLabel: 'Create task',
    fields: [
      { name: 'title', label: 'Title', required: true, maxLength: 200 },
      { name: 'description', label: 'Description', type: 'textarea', maxLength: 10000 },
      { name: 'priority', label: 'Priority', type: 'select', options: ['critical', 'high', 'medium', 'low'] },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        options: ['todo', 'in_progress', 'done'],
      },
    ],
    initial: { title: '', description: '', priority: 'medium', status: 'todo' },
  },
  'test-case': {
    title: 'Create test case',
    submitLabel: 'Create test case',
    fields: [
      { name: 'title', label: 'Title', required: true, maxLength: 200 },
      { name: 'preconditions', label: 'Preconditions', type: 'textarea', maxLength: 10000 },
    ],
    initial: { title: '', preconditions: '' },
  },
  'test-run': {
    title: 'Start test run',
    submitLabel: 'Start run',
    fields: [
      { name: 'executedBy', label: 'Executed by', required: true, maxLength: 120 },
      { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 10000 },
    ],
    initial: { executedBy: '', notes: '' },
  },
};

function CreateEntityDialog({
  entity,
  onSubmit,
  onClose,
}: {
  entity: EntityKind;
  onSubmit: (entity: EntityKind, values: Record<string, string>) => string | null;
  onClose: () => void;
}) {
  const config = createConfigs[entity];
  return (
    <GenericFormDialog
      title={config.title}
      fields={config.fields}
      initial={config.initial}
      submitLabel={config.submitLabel}
      onSubmit={(values) => onSubmit(entity, values)}
      onClose={onClose}
    />
  );
}

function ConfirmDialog({
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal title={title} onClose={onClose}>
      <div className="p-5">
        <p className="text-sm leading-6 text-slate-600">{message}</p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function ProjectsPage({
  projects,
  onCreate,
  onOpenSettings,
  onOpenRequirements,
  status,
}: {
  projects: Project[];
  onCreate: () => void;
  onOpenSettings: (projectId: string) => void;
  onOpenRequirements: (projectId: string) => void;
  status: Status;
}) {
  return (
    <PageShell
      title="Projects"
      subtitle="Create and manage the projects in your workspace."
      status={status}
      action={
        <button
          type="button"
          onClick={onCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
        >
          <PlusIcon />
          Create project
        </button>
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        {projects.map((project) => (
          <article key={project.id} className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-blue-50 text-sm font-bold text-blue-700">
                {project.key.slice(0, 2)}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold text-slate-900">{project.name}</h2>
                  {project.archived && <Badge tone="amber">Archived</Badge>}
                </div>
                <p className="mt-1 text-sm text-slate-500">{project.key}</p>
              </div>
            </div>
            <p className="mt-4 text-sm text-slate-600">{project.description || 'No description.'}</p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => onOpenSettings(project.id)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700"
              >
                Settings
              </button>
              <button
                type="button"
                onClick={() => onOpenRequirements(project.id)}
                className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700"
              >
                Requirements
              </button>
            </div>
          </article>
        ))}
      </div>
    </PageShell>
  );
}

function OverviewPage({
  project,
  onNavigate,
  status,
}: {
  project: Project;
  onNavigate: (page: Page) => void;
  status: Status;
}) {
  const cards = [
    { label: 'Epics', value: '1', page: 'epics' as Page },
    { label: 'Requirements', value: '1', page: 'requirements' as Page },
    { label: 'Sprints', value: '1', page: 'sprints' as Page },
    { label: 'Test cases', value: '1', page: 'test-cases' as Page },
  ];
  return (
    <PageShell
      title={`${project.name} overview`}
      subtitle="A quick view of project planning and quality."
      status={status}
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => onNavigate(card.page)}
            className="rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-blue-300"
          >
            <p className="text-sm text-slate-500">{card.label}</p>
            <p className="mt-2 text-3xl font-bold text-slate-900">{card.value}</p>
          </button>
        ))}
      </div>
      <div className="mt-5 grid gap-5 md:grid-cols-2">
        <Panel title="Traceability">
          <p className="text-sm leading-6 text-slate-600">Epic → requirement → test case → step → result.</p>
          <button
            type="button"
            onClick={() => onNavigate('requirement-detail')}
            className="mt-4 rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700"
          >
            Open requirement
          </button>
        </Panel>
        <Panel title="Live status">
          <p className="text-sm leading-6 text-slate-600">Requirement status is derived from linked test results.</p>
          <button
            type="button"
            onClick={() => onNavigate('board')}
            className="mt-4 rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700"
          >
            Open sprint board
          </button>
        </Panel>
      </div>
    </PageShell>
  );
}

function EpicsPage({
  epics,
  onCreate,
  onNavigate,
  status,
}: {
  epics: Epic[];
  onCreate: () => void;
  onNavigate: (page: Page) => void;
  status: Status;
}) {
  return (
    <PageShell
      title="Epics"
      subtitle="Organize the major planning areas of the project."
      status={status}
      action={
        <button
          type="button"
          onClick={onCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
        >
          <PlusIcon />
          Create epic
        </button>
      }
    >
      <div className="space-y-3">
        {epics.map((epic) => (
          <article
            key={epic.id}
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5"
          >
            <div>
              <p className="text-xs font-medium text-slate-500">{epic.key}</p>
              <h2 className="mt-1 font-semibold text-slate-900">{epic.title}</h2>
              <p className="mt-1 text-sm text-slate-500">{epic.description}</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('requirements')}
                className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700"
              >
                Requirements
              </button>
            </div>
          </article>
        ))}
      </div>
    </PageShell>
  );
}

function RequirementsPage({
  requirements,
  onCreate,
  onOpen,
  status,
}: {
  requirements: Requirement[];
  onCreate: () => void;
  onOpen: (requirementId: string) => void;
  status: Status;
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [includeArchived, setIncludeArchived] = useState(false);
  const filtered = requirements.filter((requirement) => {
    const matchesText = `${requirement.key} ${requirement.title} ${requirement.description}`
      .toLowerCase()
      .includes(query.toLowerCase());
    const matchesStatus = statusFilter === 'all' || requirement.status === statusFilter;
    return matchesText && matchesStatus && (includeArchived || !requirement.archived);
  });

  return (
    <PageShell
      title="Requirements"
      subtitle="Search, filter and open functional requirements."
      status={status}
      action={
        <button
          type="button"
          onClick={onCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
        >
          <PlusIcon />
          Create requirement
        </button>
      }
    >
      <div className="mb-5 grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-[1fr_180px_auto]">
        <input
          aria-label="Search requirements"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search key, title or description"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          aria-label="Filter status"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="all">All statuses</option>
          <option value="verified">Verified</option>
          <option value="waiting">Waiting</option>
          <option value="failed">Failed</option>
          <option value="no_tests">No tests</option>
        </select>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={includeArchived}
            onChange={(event) => setIncludeArchived(event.target.checked)}
          />
          Include archived
        </label>
      </div>
      <div className="space-y-3">
        {filtered.map((requirement) => (
          <button
            key={requirement.id}
            type="button"
            onClick={() => onOpen(requirement.id)}
            className="w-full rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-blue-300"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-slate-500">{requirement.key}</p>
                <h2 className="mt-1 font-semibold text-slate-900">{requirement.title}</h2>
                <p className="mt-1 text-sm text-slate-500">{requirement.epic}</p>
              </div>
              <Badge
                tone={requirement.status === 'verified' ? 'green' : requirement.status === 'failed' ? 'red' : 'amber'}
              >
                {requirement.status.replace('_', ' ')}
              </Badge>
            </div>
          </button>
        ))}
        {filtered.length === 0 && (
          <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            No requirements match the filters.
          </p>
        )}
      </div>
    </PageShell>
  );
}

function SprintsPage({
  sprints,
  onCreate,
  onOpenBoard,
  status,
}: {
  sprints: Sprint[];
  onCreate: () => void;
  onOpenBoard: () => void;
  status: Status;
}) {
  return (
    <PageShell
      title="Sprints"
      subtitle="Plan work and move requirements through sprint states."
      status={status}
      action={
        <button
          type="button"
          onClick={onCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
        >
          <PlusIcon />
          Create sprint
        </button>
      }
    >
      <div className="space-y-3">
        {sprints.map((sprint) => (
          <article
            key={sprint.id}
            className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5"
          >
            <div>
              <h2 className="font-semibold text-slate-900">{sprint.name}</h2>
              <p className="mt-1 text-sm text-slate-500">{sprint.goal}</p>
            </div>
            <div className="flex items-center gap-3">
              <Badge tone={sprint.state === 'active' ? 'green' : 'blue'}>{sprint.state}</Badge>
              <button
                type="button"
                onClick={onOpenBoard}
                className="rounded-lg bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700"
              >
                Open board
              </button>
            </div>
          </article>
        ))}
      </div>
    </PageShell>
  );
}

function TasksPage({
  tasks,
  onCreate,
  onSetStatus,
  status,
}: {
  tasks: Task[];
  onCreate: () => void;
  onSetStatus: (taskId: string, nextStatus: Task['status']) => void;
  status: Status;
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const filtered = tasks.filter((task) => statusFilter === 'all' || task.status === statusFilter);

  return (
    <PageShell
      title="Tasks"
      subtitle="Add and track the tasks that belong to your project."
      status={status}
      action={
        <button
          type="button"
          onClick={onCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
        >
          <PlusIcon />
          Create task
        </button>
      }
    >
      <div className="mb-5 flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <label htmlFor="task-status-filter" className="text-sm font-semibold text-slate-700">
          Status
        </label>
        <select
          id="task-status-filter"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="all">All tasks</option>
          <option value="todo">To do</option>
          <option value="in_progress">In progress</option>
          <option value="done">Done</option>
        </select>
      </div>

      <div className="space-y-3">
        {filtered.map((task) => {
          const nextStatus = task.status === 'todo' ? 'in_progress' : task.status === 'in_progress' ? 'done' : 'todo';
          const actionLabel = task.status === 'todo' ? 'Start' : task.status === 'in_progress' ? 'Complete' : 'Reopen';
          return (
            <article key={task.id} className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-slate-900">{task.title}</h2>
                    <Badge tone={task.status === 'done' ? 'green' : task.status === 'in_progress' ? 'blue' : 'amber'}>
                      {task.status.replace('_', ' ')}
                    </Badge>
                  </div>
                  <p className="mt-2 text-sm text-slate-600">{task.description || 'No description.'}</p>
                  <p className="mt-2 text-xs font-medium uppercase tracking-wide text-slate-400">
                    {task.priority} priority
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSetStatus(task.id, nextStatus)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {actionLabel}
                </button>
              </div>
            </article>
          );
        })}
        {filtered.length === 0 && (
          <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            No tasks match this status.
          </p>
        )}
      </div>
    </PageShell>
  );
}

function BoardPage({ onOpenRequirement, status }: { onOpenRequirement: () => void; status: Status }) {
  const columns = [
    { title: 'Planned', item: 'Create and manage projects' },
    { title: 'In progress', item: 'Run project key validation' },
    { title: 'Completed', item: 'Document project rules' },
  ];
  return (
    <PageShell title="Sprint board" subtitle="Requirements and test progress for the active sprint." status={status}>
      <div className="grid gap-4 lg:grid-cols-3">
        {columns.map((column) => (
          <section key={column.title} className="rounded-xl border border-slate-200 bg-slate-100 p-4">
            <h2 className="text-sm font-semibold text-slate-700">{column.title}</h2>
            <button
              type="button"
              onClick={onOpenRequirement}
              className="mt-3 w-full rounded-lg border border-slate-200 bg-white p-4 text-left shadow-sm"
            >
              <p className="text-sm font-semibold text-slate-900">{column.item}</p>
              <p className="mt-2 text-xs text-slate-500">RIP-REQ-001</p>
            </button>
          </section>
        ))}
      </div>
    </PageShell>
  );
}

function TestCasesPage({
  testCases,
  onCreate,
  onOpen,
  status,
}: {
  testCases: TestCase[];
  onCreate: () => void;
  onOpen: (testCaseId: string) => void;
  status: Status;
}) {
  return (
    <PageShell
      title="Test cases"
      subtitle="Create test cases and ordered steps linked to requirements."
      status={status}
      action={
        <button
          type="button"
          onClick={onCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
        >
          <PlusIcon />
          Create test case
        </button>
      }
    >
      <div className="space-y-3">
        {testCases.map((testCase) => (
          <button
            key={testCase.id}
            type="button"
            onClick={() => onOpen(testCase.id)}
            className="w-full rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-blue-300"
          >
            <p className="text-xs text-slate-500">{testCase.key}</p>
            <h2 className="mt-1 font-semibold text-slate-900">{testCase.title}</h2>
            <p className="mt-1 text-sm text-slate-500">{testCase.preconditions || 'No preconditions.'}</p>
          </button>
        ))}
      </div>
    </PageShell>
  );
}

function TestRunsPage({
  runs,
  onCreate,
  onOpen,
  status,
}: {
  runs: TestRun[];
  onCreate: () => void;
  onOpen: (runId: string) => void;
  status: Status;
}) {
  return (
    <PageShell
      title="Test runs"
      subtitle="Review test execution history and step results."
      status={status}
      action={
        <button
          type="button"
          onClick={onCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
        >
          <PlusIcon />
          Start test run
        </button>
      }
    >
      <div className="space-y-3">
        {runs.map((run) => (
          <button
            key={run.id}
            type="button"
            onClick={() => onOpen(run.id)}
            className="w-full rounded-xl border border-slate-200 bg-white p-5 text-left hover:border-blue-300"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500">{run.key}</p>
                <h2 className="mt-1 font-semibold text-slate-900">{run.testCase}</h2>
                <p className="mt-1 text-sm text-slate-500">{run.executedBy}</p>
              </div>
              <Badge tone={run.outcome === 'passed' ? 'green' : run.outcome === 'failed' ? 'red' : 'amber'}>
                {run.outcome}
              </Badge>
            </div>
          </button>
        ))}
      </div>
    </PageShell>
  );
}

function ProjectSettingsPage({
  project,
  onEdit,
  onArchive,
  onOpenRequirements,
  status,
}: {
  project: Project;
  onEdit: () => void;
  onArchive: () => void;
  onOpenRequirements: () => void;
  status: Status;
}) {
  return (
    <PageShell
      title="Project settings"
      subtitle="Edit project details and archive status."
      status={status}
      action={
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onEdit}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={onArchive}
            className="rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-700"
          >
            {project.archived ? 'Unarchive' : 'Archive'}
          </button>
        </div>
      }
    >
      <Panel title="Project details">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-400">Key</dt>
            <dd className="mt-1 font-semibold text-slate-900">{project.key}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-400">Name</dt>
            <dd className="mt-1 font-semibold text-slate-900">{project.name}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs uppercase tracking-wide text-slate-400">Description</dt>
            <dd className="mt-1 text-sm text-slate-600">{project.description || 'No description.'}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wide text-slate-400">Status</dt>
            <dd className="mt-1">
              <Badge tone={project.archived ? 'amber' : 'green'}>{project.archived ? 'Archived' : 'Active'}</Badge>
            </dd>
          </div>
        </dl>
        <button
          type="button"
          onClick={onOpenRequirements}
          className="mt-6 rounded-lg bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700"
        >
          Open requirements
        </button>
      </Panel>
    </PageShell>
  );
}

function TestCaseDetail({ testCase, onBack, status }: { testCase: TestCase; onBack: () => void; status: Status }) {
  return (
    <PageShell
      title={testCase.title}
      subtitle={`${testCase.key} · test case detail`}
      status={status}
      action={
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
        >
          <ArrowIcon /> Test cases
        </button>
      }
    >
      <div className="grid gap-5 md:grid-cols-2">
        <Panel title="Preconditions">
          <p className="text-sm text-slate-600">{testCase.preconditions || 'No preconditions.'}</p>
        </Panel>
        <Panel title="Ordered steps">
          <ol className="space-y-3 text-sm text-slate-700">
            <li>1. Open the project creation page.</li>
            <li>2. Enter a project key.</li>
            <li>3. Save and verify the project appears.</li>
          </ol>
        </Panel>
      </div>
    </PageShell>
  );
}

function RunDetail({ run, onBack, status }: { run: TestRun; onBack: () => void; status: Status }) {
  return (
    <PageShell
      title={run.key}
      subtitle={`${run.testCase} · test run detail`}
      status={status}
      action={
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700"
        >
          <ArrowIcon /> Test runs
        </button>
      }
    >
      <Panel title="Execution details">
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase text-slate-400">Executed by</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900">{run.executedBy}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase text-slate-400">Outcome</dt>
            <dd className="mt-1">
              <Badge tone={run.outcome === 'passed' ? 'green' : run.outcome === 'failed' ? 'red' : 'amber'}>
                {run.outcome}
              </Badge>
            </dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs uppercase text-slate-400">Notes</dt>
            <dd className="mt-1 text-sm text-slate-600">{run.notes || 'No notes.'}</dd>
          </div>
        </dl>
      </Panel>
    </PageShell>
  );
}

function RequirementDetail({
  requirement,
  criteria,
  project,
  status,
  onNavigate,
  onEdit,
  onArchive,
  onAddCriterion,
  onEditCriterion,
  onDeleteCriterion,
  onOpenTestCase,
  onOpenRun,
}: {
  requirement: Requirement;
  criteria: Criterion[];
  project: Project;
  status: Status;
  onNavigate: (page: Page) => void;
  onEdit: () => void;
  onArchive: () => void;
  onAddCriterion: () => void;
  onEditCriterion: (index: number) => void;
  onDeleteCriterion: (index: number) => void;
  onOpenTestCase: () => void;
  onOpenRun: () => void;
}) {
  const statusTone = requirement.status === 'verified' ? 'green' : requirement.status === 'failed' ? 'red' : 'amber';
  return (
    <main className="min-w-0 flex-1 bg-slate-50">
      <div className="border-b border-slate-200 bg-white px-5 py-3 text-sm text-slate-500">
        <button type="button" onClick={() => onNavigate('projects')} className="hover:text-blue-700">
          Projects
        </button>
        <ChevronIcon className="mx-1 inline h-4 w-4" />
        <button type="button" onClick={() => onNavigate('settings')} className="hover:text-blue-700">
          {project.key}
        </button>
        <ChevronIcon className="mx-1 inline h-4 w-4" />
        <button
          type="button"
          onClick={() => onNavigate('requirements')}
          className="font-medium text-slate-700 hover:text-blue-700"
        >
          Requirements
        </button>
      </div>

      <div className="mx-auto max-w-6xl px-5 py-8 lg:px-8">
        <button
          type="button"
          onClick={() => onNavigate('requirements')}
          className="mb-5 inline-flex items-center gap-2 text-sm font-semibold text-blue-700"
        >
          <ArrowIcon /> Requirements
        </button>

        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="text-3xl font-bold tracking-tight text-slate-900">{requirement.title}</h1>
                <Badge tone={statusTone}>{requirement.status.replace('_', ' ')}</Badge>
                {requirement.archived && <Badge tone="amber">Archived</Badge>}
              </div>
              <p className="mt-2 text-sm font-medium text-slate-500">{requirement.key}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Badge>{requirement.epic}</Badge>
                <Badge tone="amber">{requirement.priority} priority</Badge>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onEdit}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={onArchive}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {requirement.archived ? 'Unarchive' : 'Archive'}
              </button>
            </div>
          </div>
          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 p-5">
            <h2 className="text-sm font-semibold text-slate-900">Description</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{requirement.description}</p>
          </div>
        </div>

        <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-5">
            <Panel title="Acceptance criteria">
              <div className="space-y-3">
                {criteria.map((criterion, index) => (
                  <div
                    key={criterion.id}
                    className="flex items-center gap-3 rounded-lg border border-slate-200 px-4 py-3"
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-600">
                      {index + 1}
                    </span>
                    <p className="min-w-0 flex-1 text-sm text-slate-700">{criterion.text}</p>
                    <button
                      type="button"
                      onClick={() => onEditCriterion(index)}
                      className="text-sm font-medium text-blue-700 hover:text-blue-800"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteCriterion(index)}
                      aria-label={`Delete criterion ${index + 1}`}
                      className="text-sm font-medium text-slate-400 hover:text-red-600"
                    >
                      ×
                    </button>
                  </div>
                ))}
                {criteria.length === 0 && <p className="text-sm text-slate-500">No acceptance criteria yet.</p>}
              </div>
              <button
                type="button"
                onClick={onAddCriterion}
                className="mt-4 inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700"
              >
                <PlusIcon /> Add criterion
              </button>
            </Panel>

            <Panel title="Linked test cases">
              <button
                type="button"
                onClick={onOpenTestCase}
                className="flex w-full items-center justify-between rounded-lg border border-slate-200 p-4 text-left hover:border-blue-300"
              >
                <div>
                  <p className="font-medium text-slate-900">Project key validation</p>
                  <p className="mt-1 text-sm text-slate-500">RIP-TC-001 · Passed</p>
                </div>
                <Badge tone="green">Passed</Badge>
              </button>
            </Panel>
          </div>

          <div className="space-y-5">
            <Panel title="Test run history">
              <button type="button" onClick={onOpenRun} className="w-full border-l-2 border-emerald-500 pl-4 text-left">
                <p className="text-sm font-semibold text-slate-900">Passed</p>
                <p className="mt-1 text-xs text-slate-500">Today, 10:42 · QA Analyst</p>
              </button>
            </Panel>

            <Panel title="Traceability">
              <div className="space-y-3 text-sm">
                <button
                  type="button"
                  onClick={() => onNavigate('epics')}
                  className="flex w-full items-center justify-between hover:text-blue-700"
                >
                  <span className="text-slate-500">Epic</span>
                  <span className="font-medium text-slate-900">Project management</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('requirements')}
                  className="flex w-full items-center justify-between hover:text-blue-700"
                >
                  <span className="text-slate-500">Requirement</span>
                  <span className="font-medium text-slate-900">{requirement.key}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenTestCase}
                  className="flex w-full items-center justify-between hover:text-blue-700"
                >
                  <span className="text-slate-500">Test case</span>
                  <span className="font-medium text-slate-900">RIP-TC-001</span>
                </button>
              </div>
            </Panel>
          </div>
        </div>

        <footer className="mt-8 border-t border-slate-200 pt-5 text-xs text-slate-500">
          <SystemStatus status={status} />
        </footer>
      </div>
    </main>
  );
}

export function WorkspacePage() {
  const [status, setStatus] = useState<Status>({ kind: 'loading' });
  const [page, setPage] = useState<Page>(pageFromHash);
  const [projects, setProjects] = usePersistedState('ripple-projects', initialProjects);
  const [epics, setEpics] = usePersistedState('ripple-epics', initialEpics);
  const [requirements, setRequirements] = usePersistedState('ripple-requirements', initialRequirements);
  const [criteria, setCriteria] = usePersistedState('ripple-criteria', initialCriteria);
  const [sprints, setSprints] = usePersistedState('ripple-sprints', initialSprints);
  const [tasks, setTasks] = usePersistedState('ripple-tasks', initialTasks);
  const [testCases, setTestCases] = usePersistedState('ripple-test-cases', initialTestCases);
  const [runs, setRuns] = usePersistedState('ripple-runs', initialRuns);
  const [selectedProjectId, setSelectedProjectId] = useState(initialProjects[0]!.id);
  const [selectedRequirementId, setSelectedRequirementId] = useState(initialRequirements[0]!.id);
  const [selectedTestCaseId, setSelectedTestCaseId] = useState(initialTestCases[0]!.id);
  const [selectedRunId, setSelectedRunId] = useState(initialRuns[0]!.id);
  const [dialog, setDialog] = useState<DialogState>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchAppInfo(controller.signal)
      .then((info) => setStatus({ kind: 'ok', info }))
      .catch(() => {
        if (!controller.signal.aborted) setStatus({ kind: 'error' });
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const syncPage = () => setPage(pageFromHash());
    window.addEventListener('popstate', syncPage);
    window.addEventListener('hashchange', syncPage);
    return () => {
      window.removeEventListener('popstate', syncPage);
      window.removeEventListener('hashchange', syncPage);
    };
  }, []);

  const navigate = (nextPage: Page) => {
    setPage(nextPage);
    if (window.location.hash !== `#${nextPage}`) window.history.pushState({}, '', `#${nextPage}`);
  };

  const project = projects.find((item) => item.id === selectedProjectId) ?? projects[0]!;
  const requirement = requirements.find((item) => item.id === selectedRequirementId) ?? requirements[0]!;
  const testCase = testCases.find((item) => item.id === selectedTestCaseId) ?? testCases[0]!;
  const run = runs.find((item) => item.id === selectedRunId) ?? runs[0]!;
  const activeCriteria = criteria[requirement.id] ?? [];

  const openProject = (projectId: string) => {
    setSelectedProjectId(projectId);
    navigate('settings');
  };

  const openRequirement = (requirementId: string) => {
    setSelectedRequirementId(requirementId);
    navigate('requirement-detail');
  };

  const openTestCase = (testCaseId: string) => {
    setSelectedTestCaseId(testCaseId);
    navigate('test-case-detail');
  };

  const openRun = (runId: string) => {
    setSelectedRunId(runId);
    navigate('run-detail');
  };

  const createEntity = (entity: EntityKind, values: Record<string, string>): string | null => {
    const id = `${entity}-${Date.now()}`;
    if (entity === 'project') {
      const key = fieldValue(values, 'key').trim().toUpperCase();
      if (!/^[A-Z][A-Z0-9]{1,9}$/.test(key)) return 'Project key must contain 2-10 letters or digits.';
      if (projects.some((item) => item.key === key)) return 'This project key already exists.';
      const created: Project = {
        id,
        key,
        name: fieldValue(values, 'name').trim(),
        description: fieldValue(values, 'description').trim(),
        archived: false,
      };
      setProjects((current) => [...current, created]);
      setSelectedProjectId(id);
      navigate('settings');
      return null;
    }
    if (entity === 'epic') {
      const sequence = epics.length + 1;
      setEpics((current) => [
        ...current,
        {
          id,
          key: `${project.key}-EP-${String(sequence).padStart(3, '0')}`,
          title: fieldValue(values, 'title').trim(),
          description: fieldValue(values, 'description').trim(),
          priority: fieldValue(values, 'priority') as Priority,
          archived: false,
        },
      ]);
      navigate('epics');
      return null;
    }
    if (entity === 'requirement') {
      const sequence = requirements.length + 1;
      const created: Requirement = {
        id,
        projectId: project.id,
        key: `${project.key}-REQ-${String(sequence).padStart(3, '0')}`,
        title: fieldValue(values, 'title').trim(),
        description: fieldValue(values, 'description').trim(),
        priority: fieldValue(values, 'priority') as Priority,
        epic: epics[0]?.title ?? 'Project management',
        status: 'no_tests',
        archived: false,
      };
      setRequirements((current) => [...current, created]);
      setCriteria((current) => ({ ...current, [id]: [] }));
      setSelectedRequirementId(id);
      navigate('requirement-detail');
      return null;
    }
    if (entity === 'sprint') {
      setSprints((current) => [
        ...current,
        { id, name: fieldValue(values, 'name').trim(), goal: fieldValue(values, 'goal').trim(), state: 'planned' },
      ]);
      navigate('sprints');
      return null;
    }
    if (entity === 'task') {
      setTasks((current) => [
        ...current,
        {
          id,
          title: fieldValue(values, 'title').trim(),
          description: fieldValue(values, 'description').trim(),
          priority: fieldValue(values, 'priority') as Priority,
          status: fieldValue(values, 'status') as Task['status'],
        },
      ]);
      navigate('tasks');
      return null;
    }
    if (entity === 'test-case') {
      const sequence = testCases.length + 1;
      setTestCases((current) => [
        ...current,
        {
          id,
          key: `${project.key}-TC-${String(sequence).padStart(3, '0')}`,
          title: fieldValue(values, 'title').trim(),
          preconditions: fieldValue(values, 'preconditions').trim(),
          archived: false,
        },
      ]);
      navigate('test-cases');
      return null;
    }
    setRuns((current) => [
      ...current,
      {
        id,
        key: `${project.key}-RUN-${String(runs.length + 1).padStart(3, '0')}`,
        testCase: testCase.title,
        executedBy: fieldValue(values, 'executedBy').trim(),
        notes: fieldValue(values, 'notes').trim(),
        outcome: 'in_progress',
      },
    ]);
    navigate('test-runs');
    return null;
  };

  const editRequirement = (values: Record<string, string>): string | null => {
    setRequirements((current) =>
      current.map((item) =>
        item.id === requirement.id
          ? {
              ...item,
              title: fieldValue(values, 'title').trim(),
              description: fieldValue(values, 'description').trim(),
              priority: fieldValue(values, 'priority') as Priority,
            }
          : item,
      ),
    );
    return null;
  };

  const editProject = (values: Record<string, string>): string | null => {
    setProjects((current) =>
      current.map((item) =>
        item.id === project.id
          ? {
              ...item,
              name: fieldValue(values, 'name').trim(),
              description: fieldValue(values, 'description').trim(),
            }
          : item,
      ),
    );
    return null;
  };

  const saveCriterion = (values: Record<string, string>): string | null => {
    const text = fieldValue(values, 'text').trim();
    if (!text) return 'Criterion text is required.';
    const current = criteria[requirement.id] ?? [];
    const index = dialog?.kind === 'criterion' ? dialog.index : undefined;
    if (index === undefined) {
      setCriteria((all) => ({
        ...all,
        [requirement.id]: [...current, { id: `criterion-${Date.now()}`, text }],
      }));
    } else {
      setCriteria((all) => ({
        ...all,
        [requirement.id]: current.map((item, itemIndex) => (itemIndex === index ? { ...item, text } : item)),
      }));
    }
    return null;
  };

  const confirmDialog = () => {
    if (!dialog || dialog.kind !== 'confirm') return;
    if (dialog.action === 'archive-requirement') {
      setRequirements((current) =>
        current.map((item) => (item.id === requirement.id ? { ...item, archived: !item.archived } : item)),
      );
    } else if (dialog.action === 'archive-project') {
      setProjects((current) =>
        current.map((item) => (item.id === project.id ? { ...item, archived: !item.archived } : item)),
      );
    } else if (dialog.action === 'delete-criterion' && dialog.index !== undefined) {
      setCriteria((all) => ({
        ...all,
        [requirement.id]: (all[requirement.id] ?? []).filter((_item, index) => index !== dialog.index),
      }));
    }
    setDialog(null);
  };

  const renderDialog = () => {
    if (!dialog) return null;
    if (dialog.kind === 'create') {
      return <CreateEntityDialog entity={dialog.entity} onSubmit={createEntity} onClose={() => setDialog(null)} />;
    }
    if (dialog.kind === 'edit-requirement') {
      return (
        <GenericFormDialog
          title="Edit requirement"
          fields={[
            { name: 'title', label: 'Title', required: true, maxLength: 200 },
            { name: 'description', label: 'Description', type: 'textarea', maxLength: 10000 },
            { name: 'priority', label: 'Priority', type: 'select', options: ['critical', 'high', 'medium', 'low'] },
          ]}
          initial={{ title: requirement.title, description: requirement.description, priority: requirement.priority }}
          submitLabel="Save requirement"
          onSubmit={editRequirement}
          onClose={() => setDialog(null)}
        />
      );
    }
    if (dialog.kind === 'edit-project') {
      return (
        <GenericFormDialog
          title="Edit project"
          fields={[
            { name: 'name', label: 'Name', required: true, maxLength: 120 },
            { name: 'description', label: 'Description', type: 'textarea', maxLength: 10000 },
          ]}
          initial={{ name: project.name, description: project.description }}
          submitLabel="Save project"
          onSubmit={editProject}
          onClose={() => setDialog(null)}
        />
      );
    }
    if (dialog.kind === 'criterion') {
      const index = dialog.index;
      return (
        <GenericFormDialog
          title={index === undefined ? 'Add acceptance criterion' : 'Edit acceptance criterion'}
          fields={[{ name: 'text', label: 'Criterion text', type: 'textarea', required: true, maxLength: 10000 }]}
          initial={{ text: index === undefined ? '' : (activeCriteria[index]?.text ?? '') }}
          submitLabel={index === undefined ? 'Add criterion' : 'Save criterion'}
          onSubmit={saveCriterion}
          onClose={() => setDialog(null)}
        />
      );
    }
    if (dialog.action === 'archive-requirement') {
      return (
        <ConfirmDialog
          title="Archive requirement"
          message="The requirement will be hidden from normal lists but kept in history."
          confirmLabel="Archive requirement"
          onConfirm={confirmDialog}
          onClose={() => setDialog(null)}
        />
      );
    }
    if (dialog.action === 'archive-project') {
      return (
        <ConfirmDialog
          title="Archive project"
          message="The project will become read-only and will be hidden from active project lists."
          confirmLabel="Archive project"
          onConfirm={confirmDialog}
          onClose={() => setDialog(null)}
        />
      );
    }
    return (
      <ConfirmDialog
        title="Delete acceptance criterion"
        message="This acceptance criterion will be removed and the remaining criteria will be renumbered."
        confirmLabel="Delete criterion"
        onConfirm={confirmDialog}
        onClose={() => setDialog(null)}
      />
    );
  };

  const renderPage = () => {
    if (page === 'projects') {
      return (
        <ProjectsPage
          projects={projects}
          onCreate={() => setDialog({ kind: 'create', entity: 'project' })}
          onOpenSettings={openProject}
          onOpenRequirements={(projectId) => {
            setSelectedProjectId(projectId);
            navigate('requirements');
          }}
          status={status}
        />
      );
    }
    if (page === 'overview') return <OverviewPage project={project} onNavigate={navigate} status={status} />;
    if (page === 'epics') {
      return (
        <EpicsPage
          epics={epics}
          onCreate={() => setDialog({ kind: 'create', entity: 'epic' })}
          onNavigate={navigate}
          status={status}
        />
      );
    }
    if (page === 'requirements') {
      return (
        <RequirementsPage
          requirements={requirements.filter((item) => item.projectId === project.id)}
          onCreate={() => setDialog({ kind: 'create', entity: 'requirement' })}
          onOpen={openRequirement}
          status={status}
        />
      );
    }
    if (page === 'sprints') {
      return (
        <SprintsPage
          sprints={sprints}
          onCreate={() => setDialog({ kind: 'create', entity: 'sprint' })}
          onOpenBoard={() => navigate('board')}
          status={status}
        />
      );
    }
    if (page === 'tasks') {
      return (
        <TasksPage
          tasks={tasks}
          onCreate={() => setDialog({ kind: 'create', entity: 'task' })}
          onSetStatus={(taskId, nextStatus) =>
            setTasks((current) => current.map((task) => (task.id === taskId ? { ...task, status: nextStatus } : task)))
          }
          status={status}
        />
      );
    }
    if (page === 'board') return <BoardPage onOpenRequirement={() => navigate('requirement-detail')} status={status} />;
    if (page === 'test-cases') {
      return (
        <TestCasesPage
          testCases={testCases}
          onCreate={() => setDialog({ kind: 'create', entity: 'test-case' })}
          onOpen={openTestCase}
          status={status}
        />
      );
    }
    if (page === 'test-runs') {
      return (
        <TestRunsPage
          runs={runs}
          onCreate={() => setDialog({ kind: 'create', entity: 'test-run' })}
          onOpen={openRun}
          status={status}
        />
      );
    }
    if (page === 'settings') {
      return (
        <ProjectSettingsPage
          project={project}
          onEdit={() => setDialog({ kind: 'edit-project' })}
          onArchive={() => {
            if (project.archived) {
              setProjects((current) =>
                current.map((item) => (item.id === project.id ? { ...item, archived: false } : item)),
              );
            } else {
              setDialog({ kind: 'confirm', action: 'archive-project' });
            }
          }}
          onOpenRequirements={() => navigate('requirements')}
          status={status}
        />
      );
    }
    if (page === 'test-case-detail') {
      return <TestCaseDetail testCase={testCase} onBack={() => navigate('test-cases')} status={status} />;
    }
    if (page === 'run-detail') {
      return <RunDetail run={run} onBack={() => navigate('test-runs')} status={status} />;
    }
    return (
      <RequirementDetail
        requirement={requirement}
        criteria={activeCriteria}
        project={project}
        status={status}
        onNavigate={navigate}
        onEdit={() => setDialog({ kind: 'edit-requirement' })}
        onArchive={() => {
          if (requirement.archived) {
            setRequirements((current) =>
              current.map((item) => (item.id === requirement.id ? { ...item, archived: false } : item)),
            );
          } else {
            setDialog({ kind: 'confirm', action: 'archive-requirement' });
          }
        }}
        onAddCriterion={() => setDialog({ kind: 'criterion' })}
        onEditCriterion={(index) => setDialog({ kind: 'criterion', index })}
        onDeleteCriterion={(index) => setDialog({ kind: 'confirm', action: 'delete-criterion', index })}
        onOpenTestCase={() => openTestCase(testCases[0]!.id)}
        onOpenRun={() => openRun(runs[0]!.id)}
      />
    );
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Topbar onNavigate={navigate} onCreate={(entity) => setDialog({ kind: 'create', entity })} />
      <div className="flex min-h-[calc(100vh-4rem)]">
        <Sidebar page={page} onNavigate={navigate} />
        {renderPage()}
      </div>
      {renderDialog()}
    </div>
  );
}
