import type { ReactNode } from 'react';
import { EmptyState } from './EmptyState';
import { PageShell } from './PageShell';

export function PlaceholderPage({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <PageShell title={title} subtitle={description}>
      {children ?? (
        <EmptyState
          title="This page is ready for its stream"
          description="Business functionality will be added by the owning stream."
        />
      )}
    </PageShell>
  );
}
