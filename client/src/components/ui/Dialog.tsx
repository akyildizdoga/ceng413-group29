import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from './Button';

export function Dialog({
  title,
  children,
  onClose,
  busy = false,
  className = '',
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const node = ref.current!;
    if (node.showModal) node.showModal();
    else node.setAttribute('open', '');
    node.querySelector<HTMLElement>('input:not([type=hidden]),textarea,select,[data-cancel]')?.focus();
    return () => node.close?.();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={heading}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className={`m-auto max-h-[90dvh] w-[min(35rem,94vw)] rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${className}`}
    >
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4 dark:border-slate-700">
        <h2 id={heading} className="text-lg font-semibold tracking-tight">
          {title}
        </h2>
        <button
          type="button"
          aria-label="Close dialog"
          disabled={busy}
          onClick={onClose}
          className="grid size-8 place-items-center rounded-lg text-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          ×
        </button>
      </div>
      <div className="p-6">{children}</div>
    </dialog>
  );
}

export function useConfirmation() {
  const [request, setRequest] = useState<{ label: string; message: string; action: () => void } | null>(null);
  function ask(label: string, message: string, action: () => void) {
    setRequest({ label, message, action });
  }
  const cancel = () => setRequest(null);
  const confirmation = request && (
    <Dialog title={request.label} onClose={cancel}>
      <p className="text-sm leading-6 text-slate-600">{request.message}</p>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="secondary" data-cancel="" onClick={cancel}>
          Cancel
        </Button>
        <Button
          variant={request.label.startsWith('Restore') ? 'primary' : 'danger'}
          onClick={() => {
            cancel();
            request.action();
          }}
        >
          {request.label}
        </Button>
      </div>
    </Dialog>
  );
  return { ask, confirmation };
}
