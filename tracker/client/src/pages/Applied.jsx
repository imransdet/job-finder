import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useApplied } from '../hooks/useApplied.js';
import AppliedCard from '../components/AppliedCard.jsx';
import MetricCard from '../components/MetricCard.jsx';
import AddAppliedModal from '../components/AddAppliedModal.jsx';
import { sameCompany } from '../utils/jobMatch.js';
import { Spinner, ErrorState, EmptyState, StaleBanner } from '../components/States.jsx';

export default function Applied() {
  const { data, isLoading, isError, error, refetch } = useApplied();
  const applied = data?.applied || [];
  // ?company=… comes from "Check Duplicate" on a Top Matches card.
  const [params] = useSearchParams();
  const companyParam = params.get('company') || '';
  const returnTo = useLocation().state?.returnTo;
  const navigate = useNavigate();
  const [search, setSearch] = useState(companyParam);
  useEffect(() => {
    setSearch(companyParam);
    if (companyParam) window.scrollTo(0, 0);
  }, [companyParam]);
  const [showAdd, setShowAdd] = useState(false);
  const [statusFilter, setStatusFilter] = useState('all');

  // An application counts as an interview if its outcome is Interview OR it reached
  // the interview stage (e.g. interviewed then rejected).
  const isInterview = (a) => a.outcome === 'Interview' || a.interviewed;

  const STATUS_TABS = [
    { key: 'all', label: 'All', pred: () => true },
    { key: 'pending', label: 'Pending', pred: (a) => a.outcome === 'Pending' },
    { key: 'interviews', label: 'Interviews', pred: isInterview },
    { key: 'rejected', label: 'Rejected', pred: (a) => a.outcome === 'Rejected' },
  ];

  // Company search — case-insensitive substring, or the same company spelled differently
  // ("Talon.One GmbH" finds "Talon.One") —
  // then sorted by applied date, most recent first (entries without a date go last).
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q ? applied.filter((a) => (a.company || '').toLowerCase().includes(q) || sameCompany(a.company, q)) : [...applied];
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
    const interviews = applied.filter(isInterview).length;
    const pending = applied.filter((a) => a.outcome === 'Pending').length;
    // Response rate is computed only over entries with a known outcome (imported rows
    // have none), so it isn't diluted by the legacy history.
    const known = applied.filter((a) => a.editable && a.outcome);
    const responded = known.filter((a) => ['Interview', 'Rejected', 'Offer'].includes(a.outcome)).length;
    const rate = known.length ? Math.round((responded / known.length) * 100) : 0;
    const pendingRate = total ? Math.round((pending / total) * 100) : 0;
    // Activity: count entries applied today and within the current calendar week so far.
    const todayCount = applied.filter((a) => (a.dateApplied || '') === todayStr).length;
    const weekCount = applied.filter((a) => {
      const d = a.dateApplied || '';
      return d >= weekStartStr && d <= todayStr;
    }).length;
    return { total, interviews, pending, pendingRate, responded, known: known.length, rate, todayCount, weekCount };
  }, [applied, todayStr, weekStartStr]);

  // Apply the selected status tab to the (searched) list.
  const activeTab = STATUS_TABS.find((t) => t.key === statusFilter) || STATUS_TABS[0];
  const visible = useMemo(() => filtered.filter(activeTab.pred), [filtered, activeTab]);

  // Split the visible list into active (non-rejected) and rejected groups.
  const { activeEntries, rejectedEntries } = useMemo(() => {
    const activeEntries = visible.filter((a) => (a.outcome || 'Pending') !== 'Rejected');
    const rejectedEntries = visible.filter((a) => (a.outcome || 'Pending') === 'Rejected');
    return { activeEntries, rejectedEntries };
  }, [visible]);

  return (
    <div>
      {returnTo && (
        <button
          className="btn-secondary mb-4"
          onClick={() => navigate('/top-matches', { state: { focus: returnTo } })}
        >
          ← Back to job
        </button>
      )}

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
        <MetricCard label="Pending Response" value={`${stats.pendingRate}%`} accent="amber" hint={`${stats.pending} of ${stats.total}`} />
        <MetricCard label="Response Rate" value={`${stats.rate}%`} accent="rose" hint={`${stats.responded} of ${stats.known}`} />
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

      {/* Status filter tabs */}
      <div className="mb-5 flex flex-wrap gap-1.5">
        {STATUS_TABS.map((t) => {
          const count = filtered.filter(t.pred).length;
          const active = statusFilter === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setStatusFilter(t.key)}
              className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                active ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {t.label} <span className={active ? 'text-white/80' : 'text-slate-400'}>({count})</span>
            </button>
          );
        })}
      </div>

      {data?.meta?.stale && <StaleBanner updatedAt={data.meta.updatedAt} />}
      {isLoading && <Spinner />}
      {isError && <ErrorState error={error} onRetry={refetch} />}
      {data && !isLoading && (
        applied.length === 0 ? (
          <EmptyState title="No applications yet" hint="Mark jobs as applied to track them here." />
        ) : visible.length === 0 ? (
          <EmptyState title="Nothing here" hint="No applications match this filter/search." />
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
