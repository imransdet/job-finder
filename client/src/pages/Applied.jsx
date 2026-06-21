import { useMemo, useState } from 'react';
import { useApplied } from '../hooks/useApplied.js';
import AppliedCard from '../components/AppliedCard.jsx';
import MetricCard from '../components/MetricCard.jsx';
import AddAppliedModal from '../components/AddAppliedModal.jsx';
import { Spinner, ErrorState, EmptyState, StaleBanner } from '../components/States.jsx';

export default function Applied() {
  const { data, isLoading, isError, error, refetch } = useApplied();
  const applied = data?.applied || [];
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  // Company search — case-insensitive substring (matches both partial and exact) —
  // then sorted by applied date, most recent first (entries without a date go last).
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q ? applied.filter((a) => (a.company || '').toLowerCase().includes(q)) : [...applied];
    return list.sort((a, b) => {
      const da = a.dateApplied || '';
      const db = b.dateApplied || '';
      if (!da && !db) return 0;
      if (!da) return 1;
      if (!db) return -1;
      return db.localeCompare(da); // ISO dates: descending = newest first
    });
  }, [applied, search]);

  // "Today" and start of the current week (Monday) as YYYY-MM-DD, for activity stats.
  const { todayStr, weekStartStr } = useMemo(() => {
    const pad = (n) => String(n).padStart(2, '0');
    const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const now = new Date();
    const day = now.getDay(); // 0 = Sunday
    const monday = new Date(now);
    monday.setDate(now.getDate() - (day === 0 ? 6 : day - 1));
    return { todayStr: iso(now), weekStartStr: iso(monday) };
  }, []);

  const stats = useMemo(() => {
    const total = applied.length;
    const interviews = applied.filter((a) => a.outcome === 'Interview').length;
    const pending = applied.filter((a) => a.outcome === 'Pending').length;
    // Response rate is computed only over entries with a known outcome (imported rows
    // have none), so it isn't diluted by the legacy history.
    const known = applied.filter((a) => a.editable && a.outcome);
    const responded = known.filter((a) => ['Interview', 'Rejected', 'Offer'].includes(a.outcome)).length;
    const rate = known.length ? Math.round((responded / known.length) * 100) : 0;
    // Activity: count entries applied today and within the current calendar week so far.
    const todayCount = applied.filter((a) => (a.dateApplied || '') === todayStr).length;
    const weekCount = applied.filter((a) => {
      const d = a.dateApplied || '';
      return d >= weekStartStr && d <= todayStr;
    }).length;
    return { total, interviews, pending, rate, todayCount, weekCount };
  }, [applied, todayStr, weekStartStr]);

  // Split filtered into active (non-rejected) and rejected groups
  const { activeEntries, rejectedEntries } = useMemo(() => {
    const activeEntries = filtered.filter((a) => (a.outcome || 'Pending') !== 'Rejected');
    const rejectedEntries = filtered.filter((a) => (a.outcome || 'Pending') === 'Rejected');
    return { activeEntries, rejectedEntries };
  }, [filtered]);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-xl font-bold">Applied</h2>
        <button className="btn-primary flex items-center gap-1.5" onClick={() => setShowAdd(true)}>
          <span className="text-lg leading-none">+</span> Add Application
        </button>
      </div>

      <AddAppliedModal open={showAdd} onClose={() => setShowAdd(false)} />

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <MetricCard label="Applied Today" value={stats.todayCount} accent="brand" />
        <MetricCard label="This Week" value={stats.weekCount} accent="brand" />
        <MetricCard label="Total Applied" value={stats.total} accent="brand" />
        <MetricCard label="Interviews" value={stats.interviews} accent="emerald" />
        <MetricCard label="Pending Response" value={stats.pending} accent="amber" />
        <MetricCard label="Response Rate" value={`${stats.rate}%`} accent="rose" hint="of entries with a known outcome" />
      </div>


      <div className="mb-4">
        <input
          className="input"
          placeholder="Search by company name…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {search.trim() && (
          <p className="mt-1 text-xs text-slate-400">
            {filtered.length} match{filtered.length === 1 ? '' : 'es'} for "{search.trim()}"
          </p>
        )}
      </div>

      {data?.meta?.stale && <StaleBanner updatedAt={data.meta.updatedAt} />}
      {isLoading && <Spinner />}
      {isError && <ErrorState error={error} onRetry={refetch} />}
      {data && !isLoading && (
        applied.length === 0 ? (
          <EmptyState title="No applications yet" hint="Mark jobs as applied to track them here." />
        ) : filtered.length === 0 ? (
          <EmptyState title="No matching companies" hint="Try a different search term." />
        ) : (
          <>
            {/* Active entries: normal grid */}
            {activeEntries.length > 0 && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {activeEntries.map((entry, i) => (
                  <AppliedCard key={`${entry.id}-${i}`} entry={entry} />
                ))}
              </div>
            )}

            {/* Rejected entries: compact list view */}
            {rejectedEntries.length > 0 && (
              <div className="mt-6">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-red-600">
                  <span className="inline-block h-2 w-2 rounded-full bg-red-400"></span>
                  Rejected ({rejectedEntries.length})
                </h3>
                <div className="flex flex-col gap-2">
                  {rejectedEntries.map((entry, i) => (
                    <AppliedCard key={`${entry.id}-${i}`} entry={entry} />
                  ))}
                </div>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
