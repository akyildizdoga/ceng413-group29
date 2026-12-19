import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import type { RunOutcome, StepOutcome, StepResult } from '@ripple/shared';
import { useStatusQuery } from '../../api/useStatusQuery';
import { Button } from '../../components/ui/Button';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { formatDateTime } from '../../components/ui/formatDateTime';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { Panel } from '../../components/ui/Panel';
import { afterRunWrite, finishRun, recordStep, runQuery, testCaseRunsQuery } from './queries';

// Execute a test run (FR-18, FR-19). Owner: stream D.
// The steps are the copies taken when the run started. While the run is in progress the page refreshes
// every 5 s (useStatusQuery), so a second tester's results show up; a finished run is read-only (FR-24).

const OUTCOME_LABELS: Record<RunOutcome, string> = {
  in_progress: 'In progress',
  passed: 'Passed',
  failed: 'Failed',
  aborted: 'Aborted',
};
const OUTCOME_TONES: Record<RunOutcome, string> = {
  in_progress: 'bg-amber-50 text-amber-700',
  passed: 'bg-emerald-50 text-emerald-700',
  failed: 'bg-red-50 text-red-700',
  aborted: 'bg-slate-100 text-slate-600',
};

function OutcomeBadge({ outcome }: { outcome: RunOutcome | StepOutcome }) {
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${OUTCOME_TONES[outcome]}`}>
      {OUTCOME_LABELS[outcome]}
    </span>
  );
}

const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';

export function RunPage() {
  const params = useParams();
  const projectId = params.projectId ?? '';
  const runId = params.runId ?? '';
  const queryClient = useQueryClient();
  const [recordedBy, setRecordedBy] = useState<string>();

  const runResult = useQuery(runQuery(projectId, runId));
  const run = runResult.data;
  const live = run?.state === 'in_progress';
  // Poll only while the run is in progress; both observers share one cache entry.
  useStatusQuery({ ...runQuery(projectId, runId), enabled: live });
  const otherRuns = useStatusQuery({ ...testCaseRunsQuery(projectId, run?.testCaseId ?? ''), enabled: live });

  const record = useMutation({
    mutationFn: (args: { position: number; outcome: StepOutcome; actualResult: string; comment: string }) =>
      recordStep(runId, args.position, {
        outcome: args.outcome,
        actualResult: args.actualResult,
        comment: args.comment,
        recordedBy: (recordedBy ?? run?.executedBy ?? '').trim(),
      }),
    onSuccess: (updated) => afterRunWrite(queryClient, updated),
  });
  const finish = useMutation({
    mutationFn: (action: 'complete' | 'abort') => finishRun(runId, action),
    onSuccess: (updated) => afterRunWrite(queryClient, updated),
  });

  if (runResult.isPending) {
    return (
      <PageShell title="Test run" subtitle="">
        <LoadingState label="Loading run…" />
      </PageShell>
    );
  }
  if (!run) {
    return (
      <PageShell title="Test run" subtitle="">
        <ErrorMessage error={runResult.error} fallback="The run could not be loaded." />
      </PageShell>
    );
  }

  const name = recordedBy ?? run.executedBy;
  const unrecorded = run.steps.filter((step) => step.outcome === null).length;
  const concurrent = live ? (otherRuns.data ?? []).filter((r) => r.state === 'in_progress' && r.id !== run.id) : [];
  const abort = () => {
    if (window.confirm('Abort this run? Its results will no longer count towards the test status.')) {
      finish.mutate('abort');
    }
  };

  return (
    <PageShell
      title="Test run"
      subtitle={`Started ${formatDateTime(run.startedAt)} by ${run.executedBy}`}
      action={
        <Link
          className="text-sm font-semibold text-blue-700"
          to={`/projects/${projectId}/test-cases/${run.testCaseId}`}
        >
          Back to test case
        </Link>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-slate-500">Outcome</span>
          <OutcomeBadge outcome={run.outcome} />
          {run.notes && <span className="text-sm text-slate-600">{run.notes}</span>}
        </div>

        {concurrent.map((other) => (
          <div
            key={other.id}
            role="status"
            className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          >
            Another run of this test case is in progress (started {formatDateTime(other.startedAt)} by{' '}
            {other.executedBy}). The test&apos;s status follows the run started latest.
          </div>
        ))}

        {!live && run.finishedAt && (
          <p className="text-sm text-slate-600">
            This run was {run.state} on {formatDateTime(run.finishedAt)} and is read-only.
          </p>
        )}

        {live && (
          <label className="block max-w-sm text-sm font-medium text-slate-700">
            Recorded by
            <input className={inputClass} value={name} onChange={(e) => setRecordedBy(e.target.value)} />
          </label>
        )}

        {(record.error ?? finish.error) && <ErrorMessage error={record.error ?? finish.error} />}

        <Panel title="Steps">
          <ol className="space-y-4">
            {run.steps.map((step) => (
              <StepRow
                key={step.id}
                step={step}
                editable={live}
                disabled={record.isPending || finish.isPending || !name.trim()}
                onRecord={(outcome, actualResult, comment) =>
                  record.mutate({ position: step.position, outcome, actualResult, comment })
                }
              />
            ))}
          </ol>
        </Panel>

        {live && (
          <div className="flex flex-wrap items-center gap-3">
            <Button disabled={unrecorded > 0 || finish.isPending} onClick={() => finish.mutate('complete')}>
              Complete run
            </Button>
            <Button variant="danger" disabled={finish.isPending} onClick={abort}>
              Abort run
            </Button>
            {unrecorded > 0 && <span className="text-sm text-slate-500">{unrecorded} step(s) not recorded yet.</span>}
          </div>
        )}
      </div>
    </PageShell>
  );
}

function StepRow({
  step,
  editable,
  disabled,
  onRecord,
}: {
  step: StepResult;
  editable: boolean;
  disabled: boolean;
  onRecord: (outcome: StepOutcome, actualResult: string, comment: string) => void;
}) {
  const [actualResult, setActualResult] = useState(step.actualResult);
  const [comment, setComment] = useState(step.comment);
  const [missingActual, setMissingActual] = useState(false);

  const submit = (outcome: StepOutcome) => {
    // A failed step needs the actual result (E16); the server refuses it too.
    const missing = outcome === 'failed' && !actualResult.trim();
    setMissingActual(missing);
    if (!missing) onRecord(outcome, actualResult, comment);
  };

  return (
    <li aria-label={`Step ${step.position}`} className="rounded-lg border border-slate-200 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 text-sm">
          <p className="font-semibold text-slate-900">
            {step.position}. {step.actionSnapshot}
          </p>
          <p className="text-slate-600">Expected: {step.expectedSnapshot}</p>
        </div>
        {step.outcome ? (
          <OutcomeBadge outcome={step.outcome} />
        ) : (
          <span className="text-xs text-slate-400">Not recorded</span>
        )}
      </div>

      {editable ? (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm text-slate-700">
            Actual result
            <textarea
              className={inputClass}
              rows={2}
              value={actualResult}
              onChange={(e) => setActualResult(e.target.value)}
            />
          </label>
          <label className="block text-sm text-slate-700">
            Comment
            <textarea className={inputClass} rows={2} value={comment} onChange={(e) => setComment(e.target.value)} />
          </label>
          {missingActual && (
            <p className="text-sm text-red-700 sm:col-span-2">Describe the actual result before failing this step.</p>
          )}
          <div className="flex gap-2 sm:col-span-2">
            <Button size="sm" variant="ghost" disabled={disabled} onClick={() => submit('passed')}>
              Pass
            </Button>
            <Button size="sm" variant="danger" disabled={disabled} onClick={() => submit('failed')}>
              Fail
            </Button>
          </div>
        </div>
      ) : (
        (step.actualResult || step.comment || step.recordedBy) && (
          <div className="mt-3 space-y-1 text-sm text-slate-600">
            {step.actualResult && <div>Actual result: {step.actualResult}</div>}
            {step.comment && <div>Comment: {step.comment}</div>}
            {step.recordedBy && step.recordedAt && (
              <div>
                Recorded by {step.recordedBy}, {formatDateTime(step.recordedAt)}
              </div>
            )}
          </div>
        )
      )}
    </li>
  );
}
