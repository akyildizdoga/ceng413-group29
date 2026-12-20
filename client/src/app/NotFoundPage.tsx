import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <main className="grid min-h-[60vh] place-items-center bg-transparent px-5">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm text-slate-500">The requested Ripple page does not exist.</p>
        <Link to="/" className="mt-5 inline-block rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
          Back to projects
        </Link>
      </div>
    </main>
  );
}
