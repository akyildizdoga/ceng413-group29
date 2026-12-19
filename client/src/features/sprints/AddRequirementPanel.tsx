import { useState, type FormEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { isMissingApiRoute, useAddSprintRequirement, useRequirementCandidates } from './queries';

// Add a requirement to a sprint (FR-15). Owner: stream A. The list comes from stream B's
// GET /projects/:pid/requirements (archived ones excluded by default). A requirement already in another
// open sprint is refused by the server (409, E12) and that message is shown.

export interface AddRequirementPanelProps {
  projectId: string;
  sprintId: string;
  /** Requirements already in this sprint; they are not offered again. */
  memberIds: ReadonlySet<string>;
}

const selectClass = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';

export function AddRequirementPanel({ projectId, sprintId, memberIds }: AddRequirementPanelProps) {
  const candidates = useRequirementCandidates(projectId);
  const add = useAddSprintRequirement(projectId, sprintId);
  const [selected, setSelected] = useState('');

  if (candidates.isPending) return <LoadingState label="Loading requirements…" />;
  if (candidates.isError) {
    if (isMissingApiRoute(candidates.error)) {
      return (
        <p role="status" className="text-sm text-slate-500">
          Requirement list not available yet
        </p>
      );
    }
    return <ErrorMessage error={candidates.error} />;
  }

  const offered = candidates.data.filter((r) => r.archivedAt === null && !memberIds.has(r.id));
  if (offered.length === 0) {
    return <p className="text-sm text-slate-500">No other requirements are available to add.</p>;
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (selected) add.mutate(selected, { onSuccess: () => setSelected('') });
  };

  return (
    <form onSubmit={submit} aria-label="Add requirement" className="space-y-3">
      <label className="block text-sm font-medium text-slate-700">
        Requirement
        <select
          className={selectClass}
          value={selected}
          onChange={(e) => {
            add.reset();
            setSelected(e.target.value);
          }}
        >
          <option value="">Choose a requirement…</option>
          {offered.map((r) => (
            <option key={r.id} value={r.id}>
              {r.key} · {r.title}
            </option>
          ))}
        </select>
      </label>
      {add.error ? <ErrorMessage error={add.error} /> : null}
      <div className="flex justify-end">
        <Button type="submit" disabled={!selected || add.isPending}>
          {add.isPending ? 'Adding…' : 'Add to sprint'}
        </Button>
      </div>
    </form>
  );
}
