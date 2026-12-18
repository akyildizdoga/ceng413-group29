export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
      {label}
    </div>
  );
}
