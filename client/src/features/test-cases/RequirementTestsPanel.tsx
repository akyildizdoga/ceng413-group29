import { useState } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useConfirmation } from '../../components/ui/Dialog';
import { useTestCases } from './queries';
import { useLinkRequirementTest, useRequirementTests, useUnlinkRequirementTest } from './queries';

export interface RequirementTestsPanelProps {
  projectId: string;
  requirementId: string;
}

export function RequirementTestsPanel({ projectId, requirementId }: RequirementTestsPanelProps) {
  const [testCaseId, setTestCaseId] = useState('');
  const tests = useRequirementTests(projectId, requirementId);
  const available = useTestCases(projectId, false);
  const link = useLinkRequirementTest(projectId);
  const unlink = useUnlinkRequirementTest(projectId);
  const { ask, confirmation } = useConfirmation();
  const linkedIds = new Set((tests.data ?? []).map((testCase) => testCase.id));

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex-1 text-sm font-semibold text-slate-700 dark:text-slate-200">
          Link test case
          <select
            value={testCaseId}
            onChange={(event) => setTestCaseId(event.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          >
            <option value="">Select a test case</option>
            {(available.data ?? [])
              .filter((testCase) => !linkedIds.has(testCase.id))
              .map((testCase) => (
                <option key={testCase.id} value={testCase.id}>
                  {testCase.key} · {testCase.title}
                </option>
              ))}
          </select>
        </label>
        <Button
          disabled={!testCaseId || link.isPending}
          onClick={() => link.mutate({ requirementId, testCaseId }, { onSuccess: () => setTestCaseId('') })}
        >
          Link
        </Button>
      </div>
      {(tests.isLoading || available.isLoading) && <LoadingState label="Loading linked tests…" />}
      {tests.isError && <ErrorMessage error={tests.error} />}
      {link.isError && <ErrorMessage error={link.error} />}
      {unlink.isError && <ErrorMessage error={unlink.error} />}
      {unlink.isError && <ErrorMessage error={unlink.error} />}
      {tests.data && tests.data.length === 0 && (
        <div className="mt-4">
          <EmptyState title="No linked test cases" description="Link a test case to add traceability." />
        </div>
      )}
      {tests.data && tests.data.length > 0 && (
        <div className="mt-4 space-y-3">
          {tests.data.map((testCase) => (
            <div
              key={testCase.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700"
            >
              <div>
                <Link
                  to={`/projects/${projectId}/test-cases/${testCase.id}`}
                  className="font-semibold text-blue-700 dark:text-blue-300"
                >
                  {testCase.key} · {testCase.title}
                </Link>
                <div className="mt-1">
                  <StatusBadge status={testCase.status} />
                </div>
              </div>
              <Button
                variant="danger"
                size="sm"
                onClick={() =>
                  ask('Unlink test case', `Unlink ${testCase.key}?`, () =>
                    unlink.mutate({ requirementId, testCaseId: testCase.id }),
                  )
                }
              >
                Unlink
              </Button>
            </div>
          ))}
        </div>
      )}
      {confirmation}
    </section>
  );
}
