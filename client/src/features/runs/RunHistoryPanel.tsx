type RunHistoryBaseProps = {
  projectId: string;
};

export type RunHistoryPanelProps = RunHistoryBaseProps &
  (
    | { testCaseId: string; requirementId?: never; sprintId?: never }
    | { requirementId: string; testCaseId?: never; sprintId?: never }
    | { sprintId: string; testCaseId?: never; requirementId?: never }
  );

export function RunHistoryPanel(_props: RunHistoryPanelProps) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold text-slate-900">Run history</h2>
      <p className="mt-2 text-sm text-slate-500">No run history loaded.</p>
    </section>
  );
}
