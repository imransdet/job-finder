import { useState, useMemo } from 'react';
import { useTopMatches } from '../hooks/useTopMatches.js';
import { useArchive } from '../hooks/useArchive.js';
import TopMatchCard from '../components/TopMatchCard.jsx';
import { Spinner, ErrorState, EmptyState } from '../components/States.jsx';

function freshness(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d)) return null;
  const mins = Math.round((Date.now() - d.getTime()) / 60000);
  let rel;
  if (mins < 1) rel = 'just now';
  else if (mins < 60) rel = `${mins}m ago`;
  else if (mins < 60 * 24) rel = `${Math.round(mins / 60)}h ago`;
  else rel = `${Math.round(mins / (60 * 24))}d ago`;
  return `${rel} · ${d.toLocaleString()}`;
}

export default function TopMatches() {
  const { data, isLoading, isError, error, refetch, isFetching } = useTopMatches();
  const { archived, archive, unarchive, isArchived } = useArchive();

  const [search, setSearch] = useState('');
  const [location, setLocation] = useState('');
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const allJobs = data?.jobs || [];
  const meta = data?.meta || {};

  const filtered = useMemo(() => {
    return allJobs.filter((job) => {
      const isArc = archived.has(job.id);
      if (showArchived ? !isArc : isArc) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${job.title} ${job.company} ${job.matchReason || ''} ${job.foundVia || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (location.trim() && !(job.location || '').toLowerCase().includes(location.toLowerCase())) return false;
      if (remoteOnly && job.workplace !== 'Remote') return false;
      return true;
    });
  }, [allJobs, archived, showArchived, search, location, remoteOnly]);

  const archivedCount = allJobs.filter((j) => archived.has(j.id)).length;

  return (
    <div>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Top Matches</h2>
          <p className="text-sm text-slate-500">
            AI-scored jobs from the daily feed
            {meta.location ? ` · ${meta.location}` : ''}
            {meta.generatedAt ? ` · updated ${freshness(meta.generatedAt)}` : ''}
          </p>
        </div>
        <button className="btn-secondary whitespace-nowrap" onClick={() => refetch()} disabled={isFetching}>
          {isFetching ? 'Refreshing…' : '↻ Refresh'}
        </button>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end">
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
        <label className="flex items-center gap-1.5 pb-2 text-sm text-slate-600 cursor-pointer">
          <input
            type="checkbox"
            checked={remoteOnly}
            onChange={(e) => setRemoteOnly(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          />
          Remote only
        </label>
      </div>

      {/* Active / Archived toggle */}
      <div className="mb-4 inline-flex overflow-hidden rounded-md border border-slate-300 text-sm">
        <button
          className={`px-3 py-1.5 ${!showArchived ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
          onClick={() => setShowArchived(false)}
        >
          Active
        </button>
        <button
          className={`px-3 py-1.5 ${showArchived ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`}
          onClick={() => setShowArchived(true)}
        >
          Archived ({archivedCount})
        </button>
      </div>

      {isLoading && <Spinner label="Loading top matches…" />}
      {isError && <ErrorState error={error} onRetry={refetch} />}
      {data && !isLoading && (
        filtered.length === 0 ? (
          <EmptyState
            title={showArchived ? 'No archived jobs' : 'No matching jobs'}
            hint={showArchived ? 'Archived jobs will appear here.' : 'Try adjusting the filters, or check back after the next daily run.'}
          />
        ) : (
          <>
            <p className="mb-3 text-xs text-slate-400">
              {filtered.length} {showArchived ? 'archived' : 'active'} job{filtered.length === 1 ? '' : 's'}
            </p>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filtered.map((job) => (
                <TopMatchCard
                  key={job.id}
                  job={job}
                  isArchived={isArchived(job.id)}
                  onArchive={archive}
                  onUnarchive={unarchive}
                />
              ))}
            </div>
          </>
        )
      )}
    </div>
  );
}
