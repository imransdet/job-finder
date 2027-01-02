export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-slate-500">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" />
      <p className="mt-3 text-sm">{label}</p>
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="card border-rose-200 bg-rose-50 p-6 text-center">
      <p className="font-medium text-rose-700">Something went wrong</p>
      <p className="mt-1 text-sm text-rose-600">{error?.message || 'Unknown error'}</p>
      {onRetry && (
        <button className="btn-secondary mt-4" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title = 'Nothing here', hint }) {
  return (
    <div className="card p-10 text-center text-slate-500">
      <p className="font-medium">{title}</p>
      {hint && <p className="mt-1 text-sm text-slate-400">{hint}</p>}
    </div>
  );
}

export function StaleBanner({ updatedAt }) {
  if (!updatedAt) return null;
  const mins = Math.round((Date.now() - updatedAt) / 60000);
  return (
    <div className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-700">
      Showing cached data — last updated {mins} min{mins === 1 ? '' : 's'} ago (live fetch failed).
    </div>
  );
}

export function Notice({ children }) {
  return (
    <div className="mb-4 rounded-md border border-slate-200 bg-slate-100 px-4 py-2 text-sm text-slate-600">
      {children}
    </div>
  );
}
