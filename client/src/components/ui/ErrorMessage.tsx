import { ApiRequestError } from '../../api/http';

export function ErrorMessage({ error, fallback = 'Something went wrong.' }: { error: unknown; fallback?: string }) {
  const message =
    typeof error === 'string'
      ? error
      : error instanceof ApiRequestError
        ? error.message
        : error instanceof Error
          ? error.message
          : fallback;

  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      {message}
    </div>
  );
}
