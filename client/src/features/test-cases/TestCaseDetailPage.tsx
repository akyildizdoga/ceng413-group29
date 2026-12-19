import { useParams } from 'react-router';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageShell } from '../../components/ui/PageShell';
import { Panel } from '../../components/ui/Panel';
import { RunHistoryPanel } from '../runs/RunHistoryPanel';
import { StartRunButton } from '../runs/StartRunButton';

export function TestCaseDetailPage() {
  const { projectId, testCaseId } = useParams();
  const project = projectId ?? '';
  const testCase = testCaseId ?? '';

  return (
    <PageShell
      title="Test case detail"
      subtitle={`Test case ${testCase} for project ${project}.`}
      action={<StartRunButton projectId={project} testCaseId={testCase} stepCount={0} />}
    >
      <div className="grid gap-5 md:grid-cols-2">
        <Panel title="Preconditions">
          <p className="text-sm text-slate-500">No test case data loaded.</p>
        </Panel>
        <Panel title="Ordered steps">
          <EmptyState title="No steps loaded" description="Test steps will be provided by Stream C." />
        </Panel>
      </div>
      <div className="mt-5">
        <RunHistoryPanel projectId={project} testCaseId={testCase} />
      </div>
    </PageShell>
  );
}
