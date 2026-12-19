import { NAME_MAX, TEXT_MAX } from '@ripple/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { CountedField } from '../../components/ui/CountedField';
import { Button } from '../../components/ui/Button';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { activeSprintQuery, afterRunWrite, startRun } from './queries';

// Start a run of a test case (FR-18). Owner: stream D. Used on the test case detail page.

export interface StartRunButtonProps {
  projectId: string;
  testCaseId: string;
  stepCount: number;
}

const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';

export function StartRunButton({ projectId, testCaseId, stepCount }: StartRunButtonProps) {
  const [open, setOpen] = useState(false);
  const [executedBy, setExecutedBy] = useState('');
  const [notes, setNotes] = useState('');
  const [sprintId, setSprintId] = useState('');
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const activeSprint = useQuery({ ...activeSprintQuery(projectId), enabled: open });

  const start = useMutation({
    mutationFn: () => startRun(testCaseId, { executedBy: executedBy.trim(), notes, sprintId: sprintId || undefined }),
    onSuccess: async (run) => {
      await afterRunWrite(queryClient, run);
      await navigate(`/projects/${projectId}/runs/${run.id}`);
    },
  });

  // A test case without steps cannot be run (E2): the server refuses it too.
  if (stepCount === 0) {
    return (
      <div className="text-right">
        <Button disabled>Start run</Button>
        <p className="mt-1 text-xs text-slate-500">Add at least one step to run this test.</p>
      </div>
    );
  }

  if (!open) return <Button onClick={() => setOpen(true)}>Start run</Button>;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (executedBy.trim()) start.mutate();
  };

  return (
    <form
      onSubmit={submit}
      aria-label="Start run"
      className="w-80 rounded-xl border border-slate-200 bg-white p-4 text-left"
    >
      <CountedField
        label="Executed by"
        className="block text-sm font-medium text-slate-700"
        maxLength={NAME_MAX}
        value={executedBy}
        onChange={(e) => setExecutedBy(e.target.value)}
        required
      />
      <CountedField
        label="Notes"
        className="mt-3 block text-sm font-medium text-slate-700"
        maxLength={TEXT_MAX}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={2}
      />
      {activeSprint.data && (
        <label className="mt-3 block text-sm font-medium text-slate-700">
          Sprint
          <select className={inputClass} value={sprintId} onChange={(e) => setSprintId(e.target.value)}>
            <option value="">No sprint</option>
            <option value={activeSprint.data.id}>{activeSprint.data.name} (Active)</option>
          </select>
        </label>
      )}
      {start.error && (
        <div className="mt-3">
          <ErrorMessage error={start.error} />
        </div>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={start.isPending || !executedBy.trim()}>
          {start.isPending ? 'Starting…' : 'Start'}
        </Button>
      </div>
    </form>
  );
}
