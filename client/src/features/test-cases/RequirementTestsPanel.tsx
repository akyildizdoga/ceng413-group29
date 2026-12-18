export interface RequirementTestsPanelProps {
  projectId: string;
  requirementId: string;
}

export function RequirementTestsPanel(_props: RequirementTestsPanelProps) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <h2 className="font-semibold text-slate-900">Linked test cases</h2>
      <p className="mt-2 text-sm text-slate-500">No linked test cases loaded.</p>
    </section>
  );
}
