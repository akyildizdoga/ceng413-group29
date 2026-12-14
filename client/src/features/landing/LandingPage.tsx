import { useEffect, useState } from 'react';
import { APP_NAME, type AppInfo } from '@ripple/shared';
import { fetchAppInfo } from '../../api/client';

type Status = { kind: 'loading' } | { kind: 'ok'; info: AppInfo } | { kind: 'error' };

const capabilities = [
  { title: 'Plan', text: 'Projects, epics with priorities, and sprints.' },
  { title: 'Specify', text: 'Functional requirements with acceptance criteria.' },
  { title: 'Test', text: 'Test cases with ordered steps, linked to requirements.' },
  { title: 'Trace', text: 'Live status from epic to requirement, test, step and result.' },
];

function SystemStatus({ status }: { status: Status }) {
  if (status.kind === 'loading') return <span className="text-slate-500">Checking system status…</span>;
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

export function LandingPage() {
  const [status, setStatus] = useState<Status>({ kind: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    fetchAppInfo(controller.signal)
      .then((info) => setStatus({ kind: 'ok', info }))
      .catch(() => {
        if (!controller.signal.aborted) setStatus({ kind: 'error' });
      });
    return () => controller.abort();
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-6 py-4">
          <img src="/favicon.svg" alt="" className="h-7 w-7" />
          <span className="text-lg font-semibold tracking-tight">{APP_NAME}</span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-16">
        <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
          Requirements, sprints and tests — traced end to end.
        </h1>
        <p className="mt-4 max-w-2xl text-lg text-slate-600">
          Ripple connects what you plan to what you verify. When a test result changes, the status of its requirement
          and sprint follows.
        </p>

        <ul className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {capabilities.map((c) => (
            <li key={c.title} className="rounded-lg border border-slate-200 bg-white p-5">
              <h2 className="font-semibold text-teal-700">{c.title}</h2>
              <p className="mt-1 text-sm text-slate-600">{c.text}</p>
            </li>
          ))}
        </ul>

        <p className="mt-12 text-sm" role="status" aria-live="polite">
          <SystemStatus status={status} />
        </p>
      </main>

      <footer className="border-t border-slate-200 py-6 text-center text-sm text-slate-500">
        CENG413 Term Project · Group 29 · Okan University · Fall 2026
      </footer>
    </div>
  );
}
