import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

export function Notifications() {
  const client = useQueryClient();
  const [message, setMessage] = useState('');
  useEffect(() => {
    let timer: number | undefined;
    const unsubscribe = client.getMutationCache().subscribe((event) => {
      if (event.type !== 'updated' || event.action.type !== 'success') return;
      const label = event.mutation.meta?.successMessage;
      if (typeof label !== 'string') return;
      setMessage(label);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setMessage(''), 3500);
    });
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, [client]);
  return (
    <div role="status" className="fixed inset-x-4 bottom-5 z-50 mx-auto w-fit max-w-[90vw]">
      {message && (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium shadow-lg">
          <span className="grid size-6 place-items-center rounded-full bg-emerald-50 text-emerald-700">✓</span>
          {message}
          <button
            aria-label="Dismiss notification"
            onClick={() => setMessage('')}
            className="ml-2 text-lg text-slate-500"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
