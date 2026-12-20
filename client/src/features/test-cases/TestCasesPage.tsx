import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { createTestCaseSchema, type Priority } from '@ripple/shared';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageShell } from '../../components/ui/PageShell';
import { PriorityBadge } from '../../components/ui/PriorityBadge';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useConfirmation } from '../../components/ui/Dialog';
import { useRequirements } from '../requirements/queries';
import { useCopyTestCase, useCreateTestCase, useSetTestCaseArchived, useTestCases } from './queries';

export function TestCasesPage() {
  const { projectId } = useParams();
  const project = projectId ?? '';
  const navigate = useNavigate();
  const [includeArchived, setIncludeArchived] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    title: '',
    preconditions: '',
    priority: 'medium' as Priority,
    requirementIds: [] as string[],
  });
  const [formError, setFormError] = useState('');
  const testCases = useTestCases(project, includeArchived);
  const requirements = useRequirements(project, { includeArchived: false });
  const createTestCase = useCreateTestCase(project);
  const setArchived = useSetTestCaseArchived(project);
  const copyTestCase = useCopyTestCase(project);
  const { ask, confirmation } = useConfirmation();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = createTestCaseSchema.safeParse(form);
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid test case');
      return;
    }
    setFormError('');
    createTestCase.mutate(parsed.data, {
      onSuccess: (testCase) => {
        setShowCreate(false);
        setForm({ title: '', preconditions: '', priority: 'medium', requirementIds: [] });
        void navigate(`/projects/${project}/test-cases/${testCase.id}`);
      },
    });
  };

  return (
    <PageShell
      title="Test cases"
      subtitle="Manage test cases, ordered steps and requirement traceability."
      action={
        <Button onClick={() => setShowCreate((value) => !value)}>{showCreate ? 'Cancel' : '+ Create test case'}</Button>
      }
    >
      {showCreate && (
        <Card className="mb-5 p-5">
          <form onSubmit={submit}>
            <h2 className="mb-4 text-lg font-semibold">Add test case</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200 md:col-span-2">
                Title
                <input
                  value={form.title}
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  required
                />
              </label>
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Priority
                <select
                  value={form.priority}
                  onChange={(event) => setForm((current) => ({ ...current, priority: event.target.value as Priority }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </label>
              <label className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Preconditions
                <textarea
                  value={form.preconditions}
                  onChange={(event) => setForm((current) => ({ ...current, preconditions: event.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  rows={3}
                />
              </label>
              <fieldset className="md:col-span-2">
                <legend className="text-sm font-semibold text-slate-700 dark:text-slate-200">Requirements</legend>
                <div className="mt-2 max-h-40 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                  {(requirements.data ?? []).map((requirement) => (
                    <label key={requirement.id} className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={form.requirementIds.includes(requirement.id)}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            requirementIds: event.target.checked
                              ? [...current.requirementIds, requirement.id]
                              : current.requirementIds.filter((id) => id !== requirement.id),
                          }))
                        }
                      />
                      {requirement.key} · {requirement.title}
                    </label>
                  ))}
                  {!requirements.data?.length && <p className="text-sm text-slate-500">No requirements available.</p>}
                </div>
              </fieldset>
            </div>
            {formError && <ErrorMessage error={formError} />}
            {createTestCase.error && <ErrorMessage error={createTestCase.error} />}
            <Button type="submit" className="mt-4" disabled={createTestCase.isPending}>
              {createTestCase.isPending ? 'Creating…' : 'Create test case'}
            </Button>
          </form>
        </Card>
      )}

      <label className="mb-5 flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
        <input
          type="checkbox"
          checked={includeArchived}
          onChange={(event) => setIncludeArchived(event.target.checked)}
        />
        Include archived
      </label>

      {testCases.isLoading && <LoadingState label="Loading test cases…" />}
      {testCases.isError && <ErrorMessage error={testCases.error} />}
      {createTestCase.isError && <ErrorMessage error={createTestCase.error} />}
      {copyTestCase.isError && <ErrorMessage error={copyTestCase.error} />}
      {setArchived.isError && <ErrorMessage error={setArchived.error} />}
      {testCases.data && testCases.data.length === 0 && (
        <EmptyState
          title={includeArchived ? 'No test cases' : 'No test cases loaded'}
          description="Create a test case to begin."
        />
      )}
      {testCases.data && testCases.data.length > 0 && (
        <div className="space-y-3">
          {testCases.data.map((testCase) => (
            <Card key={testCase.id} className="p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <Link to={`/projects/${project}/test-cases/${testCase.id}`} className="block">
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{testCase.key}</p>
                  <h2 className="mt-1 font-semibold text-slate-900 dark:text-slate-100">{testCase.title}</h2>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <PriorityBadge priority={testCase.priority} />
                    <StatusBadge status={testCase.status} />
                    {testCase.archivedAt && (
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
                        Archived
                      </span>
                    )}
                  </div>
                </Link>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const includeLinks = window.confirm('Copy requirement links?');
                      copyTestCase.mutate({ testCaseId: testCase.id, input: { includeLinks } });
                    }}
                  >
                    Copy
                  </Button>
                  <Button
                    variant={testCase.archivedAt ? 'secondary' : 'danger'}
                    size="sm"
                    onClick={() =>
                      ask(
                        testCase.archivedAt ? 'Restore test case' : 'Archive test case',
                        testCase.archivedAt
                          ? 'Restore this test case?'
                          : 'Archive this test case? It will be hidden from normal test-case lists.',
                        () => setArchived.mutate({ testCaseId: testCase.id, archived: !testCase.archivedAt }),
                      )
                    }
                  >
                    {testCase.archivedAt ? 'Restore' : 'Archive'}
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      {confirmation}
    </PageShell>
  );
}
