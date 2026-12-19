export function ViewSwitcher({
  compact,
  change,
  alternative,
}: {
  compact: boolean;
  change: (value: boolean) => void;
  alternative: 'List' | 'Table';
}) {
  return (
    <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1" role="group" aria-label="Display">
      {['Cards', alternative].map((label, index) => (
        <button
          type="button"
          key={label}
          aria-pressed={compact === Boolean(index)}
          onClick={() => change(Boolean(index))}
          className="rounded-md px-3 py-1.5 text-xs font-semibold text-slate-500 aria-pressed:bg-blue-50 aria-pressed:text-blue-700"
        >
          {label}
        </button>
      ))}
    </div>
  );
}
