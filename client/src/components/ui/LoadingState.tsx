export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
      <span>{label}</span>
      <div aria-hidden="true" className="mt-4 space-y-3 motion-safe:animate-pulse">
        <div className="h-3 w-2/5 rounded bg-slate-200" />
        <div className="h-3 w-full rounded bg-slate-100" />
        <div className="h-3 w-3/4 rounded bg-slate-100" />
      </div>
    </div>
  );
}
