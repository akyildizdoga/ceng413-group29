import { useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorMessage } from '../../components/ui/ErrorMessage';
import { LoadingState } from '../../components/ui/LoadingState';
import { PriorityBadge } from '../../components/ui/PriorityBadge';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useRequirements } from '../requirements/queries';
import { useEpics } from '../epics/queries';
import { useAddSprintRequirement, useRemoveSprintRequirement, useSprintRequirements } from './queries';

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100';

export function matchesRequirementSearch(key: string, title: string, search: string, locale?: string): boolean {
  const query = search.trim();
  if (!query) return true;
  return (
    key.toLowerCase().includes(query.toLowerCase()) ||
    title.toLocaleLowerCase(locale).includes(query.toLocaleLowerCase(locale))
  );
}

/** Assigns and removes project requirements through the existing membership endpoints. */
export function ManageSprintRequirements({ projectId, sprintId }: { projectId: string; sprintId: string }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);

  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          setSaved(false);
          setOpen(true);
        }}
      >
        Manage Requirements
      </Button>
      {saved && (
        <span role="status" className="sr-only">
          Sprint requirements updated.
        </span>
      )}
      {open && (
        <ManageSprintRequirementsDialog
          projectId={projectId}
          sprintId={sprintId}
          onClose={() => setOpen(false)}
          onSaved={() => {
            setOpen(false);
            setSaved(true);
          }}
        />
      )}
    </>
  );
}

function ManageSprintRequirementsDialog({
  projectId,
  sprintId,
  onClose,
  onSaved,
}: {
  projectId: string;
  sprintId: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const requirements = useRequirements(projectId, { includeArchived: false });
  const members = useSprintRequirements(projectId, sprintId);
  const epics = useEpics(projectId, true);
  const add = useAddSprintRequirement(projectId, sprintId);
  const remove = useRemoveSprintRequirement(projectId, sprintId);
  const [selectionChanges, setSelectionChanges] = useState<Map<string, boolean>>(() => new Map());
  const [search, setSearch] = useState('');
  const [epicFilter, setEpicFilter] = useState('');
  const [saveError, setSaveError] = useState<unknown>(null);
  const [saving, setSaving] = useState(false);
  const epicById = useMemo(() => new Map((epics.data ?? []).map((epic) => [epic.id, epic])), [epics.data]);
  const currentIds = useMemo(
    () => new Set((members.data ?? []).filter((r) => r.projectId === projectId).map((r) => r.id)),
    [members.data, projectId],
  );
  const searchLocale = typeof navigator === 'undefined' ? undefined : navigator.language;
  const rows = useMemo(() => {
    const byId = new Map((requirements.data ?? []).map((requirement) => [requirement.id, requirement]));
    for (const requirement of members.data ?? []) {
      if (!byId.has(requirement.id)) byId.set(requirement.id, requirement);
    }
    return [...byId.values()]
      .filter((requirement) => requirement.projectId === projectId)
      .filter((requirement) => requirement.archivedAt === null || currentIds.has(requirement.id))
      .filter((requirement) => matchesRequirementSearch(requirement.key, requirement.title, search, searchLocale))
      .filter(
        (requirement) =>
          !epicFilter || (epicFilter === '__none__' ? !requirement.epicId : requirement.epicId === epicFilter),
      );
  }, [currentIds, epicFilter, members.data, projectId, requirements.data, search, searchLocale]);

  const selectableIds = new Set(
    (requirements.data ?? []).filter((r) => r.projectId === projectId && r.archivedAt === null).map((r) => r.id),
  );
  const pendingChanges = [...selectionChanges].filter(
    ([id, shouldBeMember]) => currentIds.has(id) !== shouldBeMember && (!shouldBeMember || selectableIds.has(id)),
  );
  const changesPending = pendingChanges.length > 0;

  const save = async () => {
    if (!members.data || !requirements.data) return;
    setSaving(true);
    setSaveError(null);
    try {
      // Complete every explicit addition before starting removals. If any add fails (including E12),
      // no existing membership is removed and the user's intended changes remain available for retry.
      for (const [id, shouldBeMember] of pendingChanges) {
        if (shouldBeMember) await add.mutateAsync(id);
      }
      for (const [id, shouldBeMember] of pendingChanges) {
        if (!shouldBeMember) await remove.mutateAsync(id);
      }
      onSaved();
    } catch (error) {
      // Some earlier requests may have succeeded. Re-read server membership and retain only the
      // user's explicit intent map, so retry applies unsatisfied changes without touching others.
      await members.refetch();
      setSaveError(error);
    } finally {
      setSaving(false);
    }
  };

  const loading = requirements.isPending || members.isPending;
  const error = requirements.error ?? members.error;

  return (
    <Dialog title="Manage Requirements" onClose={onClose} busy={saving} className="w-[min(70rem,96vw)]">
      <div className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Select the requirements for this sprint. Unchecked requirements are removed from the sprint, not deleted.
        </p>
        {loading && <LoadingState label="Loading sprint requirements…" />}
        {Boolean(error) && <ErrorMessage error={error} />}
        {Boolean(saveError) && (
          <div className="space-y-2">
            <ErrorMessage error={saveError} />
            <p role="status" className="text-sm text-slate-600 dark:text-slate-300">
              The save stopped before all changes completed. Membership was refreshed; review the selections and retry.
            </p>
          </div>
        )}
        {!loading && !error && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Search requirements
                <input
                  aria-label="Search requirements"
                  className={`${inputClass} mt-1`}
                  placeholder="ID or title"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Filter by epic
                <select
                  aria-label="Filter requirements by epic"
                  className={`${inputClass} mt-1`}
                  value={epicFilter}
                  onChange={(event) => setEpicFilter(event.target.value)}
                >
                  <option value="">All epics</option>
                  <option value="__none__">No epic</option>
                  {(epics.data ?? [])
                    .filter((epic) => epic.projectId === projectId)
                    .map((epic) => (
                      <option key={epic.id} value={epic.id}>
                        {epic.key} · {epic.title}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            {epics.isError && <ErrorMessage error={epics.error} fallback="Epic names are unavailable." />}
            {rows.length === 0 ? (
              <EmptyState
                title="No requirements found"
                description="There are no requirements matching these filters."
              />
            ) : (
              <div className="max-h-[52vh] overflow-auto rounded-lg border border-slate-200 dark:border-slate-700">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500 dark:bg-slate-950 dark:text-slate-400">
                    <tr>
                      <th scope="col" className="px-3 py-3">
                        Select
                      </th>
                      <th scope="col" className="px-3 py-3">
                        ID
                      </th>
                      <th scope="col" className="px-3 py-3">
                        Title
                      </th>
                      <th scope="col" className="px-3 py-3">
                        Epic
                      </th>
                      <th scope="col" className="px-3 py-3">
                        Priority
                      </th>
                      <th scope="col" className="px-3 py-3">
                        Test status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {rows.map((requirement) => {
                      const checked = selectionChanges.get(requirement.id) ?? currentIds.has(requirement.id);
                      const isCurrent = currentIds.has(requirement.id);
                      const canSelect = isCurrent || selectableIds.has(requirement.id);
                      const epic = requirement.epicId ? epicById.get(requirement.epicId) : undefined;
                      return (
                        <tr
                          key={requirement.id}
                          className="align-middle hover:bg-blue-50/60 dark:hover:bg-slate-800/60"
                        >
                          <td className="px-3 py-3">
                            <input
                              type="checkbox"
                              aria-label={`Select ${requirement.key}`}
                              checked={checked}
                              disabled={!canSelect || saving}
                              onChange={(event) => {
                                const isChecked = event.currentTarget.checked;
                                setSelectionChanges((current) => {
                                  const next = new Map(current);
                                  if (isChecked === currentIds.has(requirement.id)) next.delete(requirement.id);
                                  else next.set(requirement.id, isChecked);
                                  return next;
                                });
                              }}
                            />
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 font-medium text-blue-700 dark:text-blue-300">
                            {requirement.key}
                          </td>
                          <td className="px-3 py-3 font-medium text-slate-900 dark:text-slate-100">
                            {requirement.title}
                            {requirement.archivedAt && <span className="ml-2 text-xs text-slate-500">(archived)</span>}
                          </td>
                          <td className="px-3 py-3 text-slate-600 dark:text-slate-300">
                            {epic?.title ?? (requirement.epicId ? (epics.isError ? 'Unavailable' : 'Loading…') : '—')}
                          </td>
                          <td className="px-3 py-3">
                            <PriorityBadge priority={requirement.priority} />
                          </td>
                          <td className="px-3 py-3">
                            <StatusBadge status={requirement.status} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={loading || Boolean(error) || !changesPending || saving}>
            {saving ? 'Saving…' : 'Save Changes'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
