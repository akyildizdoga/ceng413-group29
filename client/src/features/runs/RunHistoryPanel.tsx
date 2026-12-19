import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { useStatusQuery } from '../../api/useStatusQuery';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { formatDateTime } from '../../components/ui/formatDateTime';
import { LoadingState } from '../../components/ui/LoadingState';
import { Panel } from '../../components/ui/Panel';
import { OutcomeBadge } from './OutcomeBadge';
import { projectSprintsQuery, runHistoryQuery } from './queries';

// Execution history (FR-24). Owner: stream D. Shown on the test case, requirement and sprint pages.
// Newest run first; refreshes every 5 s while the tab is visible (useStatusQuery).

type RunHistoryBaseProps = {
  projectId: string;
};

export type RunHistoryPanelProps = RunHistoryBaseProps &
  (
    | { testCaseId: string; requirementId?: never; sprintId?: never }
    | { requirementId: string; testCaseId?: never; sprintId?: never }
    | { sprintId: string; testCaseId?: never; requirementId?: never }
  );

export function RunHistoryPanel(props: RunHistoryPanelProps) {
  const { projectId } = props;
  const runs = useStatusQuery(runHistoryQuery(props));
  // On a sprint's own page every run has that sprint, so the column is left out.
  const showSprint = !props.sprintId;
  const anyTagged = runs.data?.some((run) => run.sprintId !== null) ?? false;
  const sprints = useQuery({ ...projectSprintsQuery(projectId), enabled: showSprint && anyTagged });
  const sprintName = (sprintId: string | null) => sprints.data?.find((s) => s.id === sprintId)?.name ?? '—';

  return (
    <Panel title="Run history">
      {runs.isPending ? (
        <LoadingState label="Loading run history…" />
      ) : runs.error ? (
        <ErrorMessage error={runs.error} fallback="The run history could not be loaded." />
      ) : runs.data.length === 0 ? (
        <EmptyState title="No runs yet" description="Runs appear here once a test is executed." />
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="py-2">Started</th>
              <th className="py-2">Outcome</th>
              <th className="py-2">Executed by</th>
              {showSprint && <th className="py-2">Sprint</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {runs.data.map((run) => (
              <tr key={run.id}>
                <td className="py-2">
                  <Link className="font-semibold text-blue-700" to={`/projects/${projectId}/runs/${run.id}`}>
                    {formatDateTime(run.startedAt)}
                  </Link>
                </td>
                <td className="py-2">
                  <OutcomeBadge outcome={run.outcome} />
                </td>
                <td className="py-2 text-slate-700">{run.executedBy}</td>
                {showSprint && <td className="py-2 text-slate-700">{sprintName(run.sprintId)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  );
}
