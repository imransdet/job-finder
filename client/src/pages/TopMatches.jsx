import { useState, useCallback } from 'react';
import { useTopMatches } from '../hooks/useTopMatches.js';
import TopMatchCard from '../components/TopMatchCard.jsx';
import { Spinner, ErrorState, EmptyState } from '../components/States.jsx';

export default function TopMatches() {
  const [search, setSearch] = useState('');
  const [location, setLocation] = useState('');
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [page, setPage] = useState(1);

  const params = {};
  if (page > 1) params.page = page;
  if (search.trim()) params.search = search.trim();
  if (location.trim()) params.location = location.trim();
  if (remoteOnly) params.remote = true;

  const { data, isLoading, isError, error, refetch } = useTopMatches(params);
  const jobs = data?.jobs || [];
  const meta = data?.meta || {};

  const handleSearch = useCallback((e) => {
    e.preventDefault();
    setPage(1);
    refetch();
  }, [refetch]);

  return (
    <div>
      <div className="mb-4">
        <h2 className="text-xl font-bold">Top Matches</h2>
        <p className="text-sm text-slate-500">Jobs from external sources — apply to move them to your Applied list</p>
      </div>

      {/* Filters */}
      <form onSubmit={handleSearch} className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label className="mb-1 block text-xs font-medium text-slate-500">Search</label>
          <input
            className="input"
            placeholder="Job title, company, keywords…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex-1">
          <label className="mb-1 block text-xs font-medium text-slate-500">Location</label>
          <input
            className="input"
            placeholder="City or country…"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2 pb-1">
          <label className="flex items-center gap-1.5 text-sm text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={remoteOnly}
              onChange={(e) => setRemoteOnly(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            Remote only
          </label>
        </div>
        <button type="submit" className="btn-primary whitespace-nowrap">
          Search
        </button>
      </form>

      {/* Loading / Error / Empty states */}
      {isLoading && <Spinner />}
      {isError && <ErrorState error={error} onRetry={refetch} />}
      {data && !isLoading && (
        jobs.length === 0 ? (
          <EmptyState title="No jobs found" hint="Try adjusting your search filters." />
        ) : (
          <>
            <p className="mb-3 text-xs text-slate-400">
              Showing {jobs.length} job{jobs.length === 1 ? '' : 's'}
              {meta.total > jobs.length ? ` (page ${meta.page} of ${meta.totalPages})` : ''}
              {' '}from {meta.source || 'Arbeitnow'}
            </p>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {jobs.map((job) => (
                <TopMatchCard key={job.id} job={job} />
              ))}
            </div>

            {/* Pagination */}
            {meta.totalPages > 1 && (
              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  className="btn-ghost"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  ← Prev
                </button>
                <span className="text-sm text-slate-500">
                  Page {meta.page || page} of {meta.totalPages}
                </span>
                <button
                  className="btn-ghost"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next →
                </button>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}