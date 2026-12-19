import { useId, type ChangeEventHandler } from 'react';

interface CountedFieldProps {
  label: string;
  value: string;
  maxLength: number;
  onChange: ChangeEventHandler<HTMLInputElement | HTMLTextAreaElement>;
  className?: string;
  rows?: number;
  required?: boolean;
  placeholder?: string;
}

export function CountedField({
  label,
  value,
  maxLength,
  onChange,
  className,
  rows,
  required,
  placeholder,
}: CountedFieldProps) {
  const id = useId();
  const countId = id + '-count';
  const tone = value.length >= maxLength ? 'text-amber-700' : 'text-slate-500';
  const field = {
    id,
    value,
    maxLength,
    required,
    onChange,
    placeholder,
    'aria-describedby': countId,
    className:
      'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal text-slate-900 placeholder:text-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500',
  };
  const count = (
    <span id={countId} className={`shrink-0 text-xs font-normal tabular-nums ${tone}`}>
      {value.length}/{maxLength} <span className="sr-only">characters</span>
    </span>
  );

  if (placeholder) {
    return (
      <div className="relative min-w-0 self-start">
        <input {...field} aria-label={label} className={field.className + ' pr-20'} />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center">{count}</span>
      </div>
    );
  }

  return (
    <div className={className}>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label htmlFor={id}>{label}</label>
        {count}
      </div>
      {rows ? <textarea {...field} rows={rows} /> : <input {...field} />}
    </div>
  );
}
