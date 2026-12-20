import { TEST_STATUSES, TEST_STATUS_LABELS, type TestCaseWithStatus, type TestStatus } from '@ripple/shared';
import { Card } from '../../components/ui/Card';

export function TestCaseStatusCard({
  items,
  loading,
  error,
}: {
  items: TestCaseWithStatus[] | undefined;
  loading: boolean;
  error: boolean;
}) {
  const counts: Record<TestStatus, number> = { not_run: 0, in_progress: 0, passed: 0, failed: 0 };
  for (const item of items ?? []) counts[item.status]++;

  return (
    <Card className="h-full p-5" aria-label="Test case status">
      <h2 className="font-semibold text-slate-900 dark:text-slate-100">Test case status</h2>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Current status from test execution</p>
      {error ? (
        <p role="alert" className="my-8 text-sm text-red-700 dark:text-red-300">
          Could not load test case statuses. Retrying…
        </p>
      ) : loading || !items ? (
        <p role="status" className="my-8 text-sm text-slate-500 dark:text-slate-400">
          Loading test case status…
        </p>
      ) : !items.length ? (
        <p className="my-8 text-sm text-slate-500 dark:text-slate-400">No active test cases yet.</p>
      ) : (
        <dl className="my-6 space-y-3">
          {TEST_STATUSES.map((status) => (
            <div key={status} className="flex items-center justify-between gap-3 text-sm">
              <dt className="text-slate-600 dark:text-slate-300">{TEST_STATUS_LABELS[status]}</dt>
              <dd className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{counts[status]}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}
