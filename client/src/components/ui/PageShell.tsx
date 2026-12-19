import type { ReactNode } from 'react';
import { PageHeader } from './PageHeader';

export function PageShell({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="min-w-0 flex-1 bg-slate-50 dark:bg-slate-950">
      <div className="mx-auto max-w-6xl px-5 py-8 lg:px-8">
        <PageHeader title={title} subtitle={subtitle} action={action} />
        <div className="mt-7">{children}</div>
      </div>
    </main>
  );
}
