import { useState, type FormEvent } from 'react';
import { createSprintSchema, type CreateSprintInput } from '@ripple/shared';
import { Button } from '../../components/ui/Button';
import { ErrorMessage } from '../../components/ui/ErrorMessage';

// Create / edit form for a sprint (FR-14). Owner: stream A. Checks input with the shared contract
// before sending; the server checks again and its errors are shown below the form.

export type SprintFormValues = CreateSprintInput;

const inputClass =
  'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:ring-blue-950';
type FieldErrors = Partial<Record<keyof SprintFormValues, string>>;

export interface SprintFormProps {
  label: string;
  submitLabel: string;
  initial?: SprintFormValues;
  pending: boolean;
  disabled?: boolean;
  error: unknown;
  onSubmit: (values: SprintFormValues) => void;
  onCancel: () => void;
  showCancel?: boolean;
}

export function SprintForm({
  label,
  submitLabel,
  initial,
  pending,
  disabled = false,
  error,
  onSubmit,
  onCancel,
  showCancel = true,
}: SprintFormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [goal, setGoal] = useState(initial?.goal ?? '');
  const [startDate, setStartDate] = useState(initial?.startDate ?? '');
  const [endDate, setEndDate] = useState(initial?.endDate ?? '');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const values = { name, goal, startDate, endDate };
    const parsed = createSprintSchema.safeParse(values);
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof SprintFormValues | undefined;
        if (field && !errors[field]) errors[field] = fieldMessage(field, values[field], issue.message);
      }
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    onSubmit(parsed.data);
  };

  return (
    <form onSubmit={submit} aria-label={label} noValidate>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          Sprint name
          <input
            className={inputClass}
            placeholder="e.g. Sprint 1"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <FieldError message={fieldErrors.name} />
        </label>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          Start date
          <input type="date" className={inputClass} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          <FieldError message={fieldErrors.startDate} />
        </label>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
          End date
          <input type="date" className={inputClass} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          <FieldError message={fieldErrors.endDate} />
        </label>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 sm:col-span-2 xl:col-span-4">
          Goal
          <textarea
            className={inputClass}
            placeholder="Objective for this sprint..."
            rows={3}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
          />
          <FieldError message={fieldErrors.goal} />
        </label>
      </div>
      {error ? (
        <div className="mt-4">
          <ErrorMessage error={error} />
        </div>
      ) : null}
      <div className="mt-5 flex flex-wrap gap-2">
        {showCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={pending || disabled}>
          {pending ? 'Saving…' : submitLabel}
        </Button>
      </div>
    </form>
  );
}

const emptyMessages: Partial<Record<keyof SprintFormValues, string>> = {
  name: 'Enter a name.',
  startDate: 'Choose a start date.',
  endDate: 'Choose an end date.',
};

/** Friendly text for empty fields and the date order; other contract messages are shown as they are. */
function fieldMessage(field: keyof SprintFormValues, value: string, message: string): string {
  if (!value.trim() && emptyMessages[field]) return emptyMessages[field];
  if (field === 'endDate' && message.includes('before')) return 'The end date must not be before the start date.';
  return message;
}

function FieldError({ message }: { message: string | undefined }) {
  return message ? <span className="mt-1 block text-xs font-normal text-red-700">{message}</span> : null;
}
