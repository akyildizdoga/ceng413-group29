import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useParams } from 'react-router';
import {
  TEST_STATUS_LABELS,
  createTestStepSchema,
  updateTestCaseSchema,
  updateTestStepSchema,
  type Priority,
} from '@ripple/shared';
import { useConfirmation } from '../../components/ui/Dialog';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { PriorityBadge } from '../../components/ui/PriorityBadge';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { RunHistoryPanel } from '../runs/RunHistoryPanel';
import { StartRunButton } from '../runs/StartRunButton';
import { useCriteria, useRequirements } from '../requirements/queries';
import {
  useCopyTestCase,
  useCreateTestStep,
  useDeleteTestStep,
  useLinkRequirementTest,
  useReorderTestSteps,
  useSetTestCaseArchived,
  useTestCase,
  useTestCaseRequirements,
  useTestSteps,
  useUnlinkRequirementTest,
  useUpdateTestCase,
  useUpdateTestStep,
} from './queries';

export function TestCaseDetailPage() {
  const { projectId, testCaseId } = useParams();
  const project = projectId ?? '';
  const testCaseIdValue = testCaseId ?? '';
  const draftScope = `${project}:${testCaseIdValue}`;
  const currentScope = useRef(draftScope);
  const testCase = useTestCase(project, testCaseIdValue);
  const steps = useTestSteps(project, testCaseIdValue);
  const updateTestCase = useUpdateTestCase(project);
  const setArchived = useSetTestCaseArchived(project);
  const copyTestCase = useCopyTestCase(project);
  const createStep = useCreateTestStep(project);
  const updateStep = useUpdateTestStep(project);
  const deleteStep = useDeleteTestStep(project);
  const reorderSteps = useReorderTestSteps(project);
  const linkedRequirements = useTestCaseRequirements(project, testCaseIdValue);
  const availableRequirements = useRequirements(project, { includeArchived: false });
  const linkRequirement = useLinkRequirementTest(project);
  const unlinkRequirement = useUnlinkRequirementTest(project);
  const [requirementId, setRequirementId] = useState('');
  const [editForm, setEditForm] = useState({ title: '', preconditions: '', priority: 'medium' as Priority });
  const [stepForm, setStepForm] = useState({ action: '', expectedResult: '' });
  const [editingStepId, setEditingStepId] = useState('');
  const [editingStep, setEditingStep] = useState({ action: '', expectedResult: '' });
  const [includeLinks, setIncludeLinks] = useState(false);
  const [error, setError] = useState('');
  const [editDirty, setEditDirty] = useState(false);
  const editRevision = useRef(0);
  const { ask, confirmation } = useConfirmation();

  useEffect(() => {
    if (testCase.data && (currentScope.current !== draftScope || !editDirty)) {
      // Synchronize the editable draft with the server record once it is loaded.
      setEditForm({
        title: testCase.data.title,
        preconditions: testCase.data.preconditions,
        priority: testCase.data.priority,
      });
      if (currentScope.current !== draftScope) {
        currentScope.current = draftScope;
        editRevision.current = 0;
        setEditDirty(false);
      }
    }
  }, [testCase.data, editDirty, draftScope]);

  if (testCase.isLoading || steps.isLoading)
    return (
      <PageShell title="Test case" subtitle="">
        <LoadingState label="Loading test case…" />
      </PageShell>
    );
  if (testCase.isError)
    return (
      <PageShell title="Test case" subtitle="">
        <ErrorMessage error={testCase.error} />
      </PageShell>
    );
  if (steps.isError)
    return (
      <PageShell title="Test case" subtitle="">
        <ErrorMessage error={steps.error} />
      </PageShell>
    );
  if (!testCase.data)
    return (
      <PageShell title="Test case" subtitle="">
        <EmptyState title="Test case not found" description="" />
      </PageShell>
    );

  const submitTestCase = (event: FormEvent) => {
    event.preventDefault();
    const parsed = updateTestCaseSchema.safeParse(editForm);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid test case');
      return;
    }
    setError('');
    const submittedRevision = editRevision.current;
    const submittedScope = draftScope;
    updateTestCase.mutate(
      { testCaseId: testCaseIdValue, input: parsed.data },
      {
        onSuccess: () => {
          if (currentScope.current === submittedScope && editRevision.current === submittedRevision) {
            setEditDirty(false);
          }
        },
      },
    );
  };

  const submitStep = (event: FormEvent) => {
    event.preventDefault();
    const parsed = createTestStepSchema.safeParse(stepForm);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid step');
      return;
    }
    setError('');
    createStep.mutate(
      { testCaseId: testCaseIdValue, input: parsed.data },
      { onSuccess: () => setStepForm({ action: '', expectedResult: '' }) },
    );
  };

  const saveStep = (stepId: string) => {
    const parsed = updateTestStepSchema.safeParse(editingStep);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid step');
      return;
    }
    setError('');
    updateStep.mutate({ stepId, input: parsed.data }, { onSuccess: () => setEditingStepId('') });
  };

  const moveStep = (index: number, direction: -1 | 1) => {
    const ordered = [...(steps.data ?? [])];
    const neighbor = index + direction;
    if (neighbor < 0 || neighbor >= ordered.length) return;
    [ordered[index], ordered[neighbor]] = [ordered[neighbor]!, ordered[index]!];
    reorderSteps.mutate({ testCaseId: testCaseIdValue, ids: ordered.map((step) => step.id) });
  };

  return (
    <PageShell
      title={testCase.data.title}
      subtitle={`${testCase.data.key} · ${TEST_STATUS_LABELS[testCase.data.status]}`}
      action={
        <div className="flex flex-wrap gap-2">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={includeLinks} onChange={(event) => setIncludeLinks(event.target.checked)} />
            Copy links
          </label>
          <Button
            variant="secondary"
            onClick={() => copyTestCase.mutate({ testCaseId: testCaseIdValue, input: { includeLinks } })}
          >
            Copy
          </Button>
          <StartRunButton projectId={project} testCaseId={testCaseIdValue} stepCount={steps.data?.length ?? 0} />
        </div>
      }
    >
      {error && <ErrorMessage error={error} />}
      {updateTestCase.isError && <ErrorMessage error={updateTestCase.error} />}
      {setArchived.isError && <ErrorMessage error={setArchived.error} />}
      {copyTestCase.isError && <ErrorMessage error={copyTestCase.error} />}
      {createStep.isError && <ErrorMessage error={createStep.error} />}
      {updateStep.isError && <ErrorMessage error={updateStep.error} />}
      {deleteStep.isError && <ErrorMessage error={deleteStep.error} />}
      {reorderSteps.isError && <ErrorMessage error={reorderSteps.error} />}
      {linkRequirement.isError && <ErrorMessage error={linkRequirement.error} />}
      {unlinkRequirement.isError && <ErrorMessage error={unlinkRequirement.error} />}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <form onSubmit={submitTestCase}>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Test case</h2>
              <div className="flex gap-2">
                <PriorityBadge priority={testCase.data.priority} />
                <StatusBadge status={testCase.data.status} />
              </div>
            </div>
            <label className="mt-4 block text-sm font-semibold">
              Title
              <input
                value={editForm.title}
                onChange={(event) => {
                  editRevision.current += 1;
                  setEditDirty(true);
                  setEditForm((current) => ({ ...current, title: event.target.value }));
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
            <label className="mt-4 block text-sm font-semibold">
              Preconditions
              <textarea
                value={editForm.preconditions}
                onChange={(event) => {
                  editRevision.current += 1;
                  setEditDirty(true);
                  setEditForm((current) => ({ ...current, preconditions: event.target.value }));
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                rows={3}
              />
            </label>
            <label className="mt-4 block text-sm font-semibold">
              Priority
              <select
                value={editForm.priority}
                onChange={(event) => {
                  editRevision.current += 1;
                  setEditDirty(true);
                  setEditForm((current) => ({ ...current, priority: event.target.value as Priority }));
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="critical">Critical</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </label>
            <div className="mt-4 flex gap-2">
              <Button type="submit" disabled={updateTestCase.isPending}>
                Save
              </Button>
              <Button
                variant={testCase.data.archivedAt ? 'secondary' : 'danger'}
                onClick={() =>
                  ask(
                    testCase.data.archivedAt ? 'Restore test case' : 'Archive test case',
                    testCase.data.archivedAt
                      ? 'Restore this test case?'
                      : 'Archive this test case? It will be hidden from normal test-case lists.',
                    () =>
                      setArchived.mutate({
                        testCaseId: testCaseIdValue,
                        archived: !testCase.data.archivedAt,
                      }),
                  )
                }
              >
                {testCase.data.archivedAt ? 'Restore' : 'Archive'}
              </Button>
            </div>
          </form>
        </Card>

        <Card className="p-5">
          <h2 className="font-semibold">Ordered steps</h2>
          <form onSubmit={submitStep} className="mt-4 space-y-3">
            <input
              value={stepForm.action}
              onChange={(event) => setStepForm((current) => ({ ...current, action: event.target.value }))}
              placeholder="Action"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              required
            />
            <input
              value={stepForm.expectedResult}
              onChange={(event) => setStepForm((current) => ({ ...current, expectedResult: event.target.value }))}
              placeholder="Expected result"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              required
            />
            <Button type="submit" disabled={createStep.isPending}>
              Add step
            </Button>
          </form>
          <div className="mt-5 space-y-3">
            {(steps.data ?? []).map((step, index) => (
              <div key={step.id} className="rounded-lg border border-slate-200 p-3">
                {editingStepId === step.id ? (
                  <>
                    <input
                      value={editingStep.action}
                      onChange={(event) => setEditingStep((current) => ({ ...current, action: event.target.value }))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <input
                      value={editingStep.expectedResult}
                      onChange={(event) =>
                        setEditingStep((current) => ({ ...current, expectedResult: event.target.value }))
                      }
                      className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" onClick={() => saveStep(step.id)}>
                        Save
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setEditingStepId('')}>
                        Cancel
                      </Button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-semibold">
                      {step.position}. {step.action}
                    </p>
                    <p className="text-sm text-slate-500">{step.expectedResult}</p>
                    <div className="mt-2 flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => moveStep(index, -1)} disabled={index === 0}>
                        ↑
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => moveStep(index, 1)}
                        disabled={index === (steps.data?.length ?? 0) - 1}
                      >
                        ↓
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          setEditingStepId(step.id);
                          setEditingStep({ action: step.action, expectedResult: step.expectedResult });
                        }}
                      >
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() =>
                          ask('Delete step', `Delete step ${step.position}?`, () => deleteStep.mutate(step.id))
                        }
                      >
                        Delete
                      </Button>
                    </div>
                  </>
                )}
              </div>
            ))}
            {!steps.data?.length && <EmptyState title="No steps" description="Add the first ordered step." />}
          </div>
        </Card>
      </div>
      <Card className="mt-5 p-5">
        <h2 className="font-semibold">Linked requirements</h2>
        {linkedRequirements.isError && <ErrorMessage error={linkedRequirements.error} />}
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1 text-sm font-semibold">
            Requirement
            <select
              value={requirementId}
              onChange={(event) => setRequirementId(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">Select a requirement</option>
              {(availableRequirements.data ?? [])
                .filter((requirement) => !linkedRequirements.data?.some((linked) => linked.id === requirement.id))
                .map((requirement) => (
                  <option key={requirement.id} value={requirement.id}>
                    {requirement.key} · {requirement.title}
                  </option>
                ))}
            </select>
          </label>
          <Button
            disabled={!requirementId}
            onClick={() =>
              linkRequirement.mutate(
                { requirementId, testCaseId: testCaseIdValue },
                { onSuccess: () => setRequirementId('') },
              )
            }
          >
            Link
          </Button>
        </div>
        {linkedRequirements.data?.length ? (
          <div className="mt-4 space-y-2">
            {linkedRequirements.data.map((requirement) => (
              <div
                key={requirement.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-900 dark:text-slate-100">
                    {requirement.key} · {requirement.title}
                  </p>
                  <div className="mt-1">
                    <StatusBadge status={requirement.status} />
                  </div>
                  <RequirementAcceptanceCriteria projectId={project} requirementId={requirement.id} />
                </div>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() =>
                    ask('Unlink requirement', `Unlink ${requirement.key}?`, () =>
                      unlinkRequirement.mutate({ requirementId: requirement.id, testCaseId: testCaseIdValue }),
                    )
                  }
                >
                  Unlink
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-500">No requirements linked.</p>
        )}
      </Card>
      <div className="mt-5">
        <RunHistoryPanel projectId={project} testCaseId={testCaseIdValue} />
      </div>
      {confirmation}
    </PageShell>
  );
}

function RequirementAcceptanceCriteria({ projectId, requirementId }: { projectId: string; requirementId: string }) {
  const criteria = useCriteria(projectId, requirementId);

  return (
    <div className="mt-3 rounded-lg bg-slate-50 p-3 dark:bg-slate-950/60">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
        Acceptance criteria
      </h3>
      {criteria.isPending ? (
        <p role="status" className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Loading acceptance criteria…
        </p>
      ) : criteria.isError ? (
        <div className="mt-2">
          <ErrorMessage error={criteria.error} fallback="Acceptance criteria could not be loaded." />
        </div>
      ) : criteria.data?.length ? (
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-slate-700 dark:text-slate-300">
          {criteria.data.map((criterion) => (
            <li key={criterion.id}>{criterion.text}</li>
          ))}
        </ol>
      ) : (
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">No acceptance criteria.</p>
      )}
    </div>
  );
}
