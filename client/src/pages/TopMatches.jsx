import { useState, useMemo } from 'react';
import { useTopMatches } from '../hooks/useTopMatches.js';
import { useApplied } from '../hooks/useApplied.js';
import { useArchive } from '../hooks/useArchive.js';
import TopMatchCard from '../components/TopMatchCard.jsx';
import { Spinner } from '../components/States.jsx';

const todayStr = () => new Date().toISOString().slice(0, 10);
const MIN_SCORE = 50;

// "Today — Sat, 7 Jun 2026" / "Yesterday — …" / "Fri, 6 Jun 2026"
function dayLabel(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  if (isNaN(d)) return dateStr || 'Unknown date';
  const today = todayStr();
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const pretty = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  if (dateStr === today) return `Today — ${pretty}`;
  if (dateStr === yesterday) return `Yesterday — ${pretty}`;
  return pretty;
}

// LinkedIn first (default), then Xing.
const SOURCES = [
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'xing', label: 'Xing' },
];

// The body of a single source: fetches its own feed and renders the grouped list.
function TopMatchesList({ source }) {
  const { data, isLoading, isError, error, refetch, isFetching } = useTopMatches({ source });
  const { data: appliedData } = useApplied();
  const { archived, archive, unarchive, isArchived } = useArchive();

  const [showArchived, setShowArchived] = useState(false);

  const allJobs = data?.jobs || [];

  // Map company -> most recent applied date, to tag matches from companies you've applied to.
  const appliedByCompany = useMemo(() => {
    const applied = appliedData?.applied || [];
    const map = new Map();
    for (const a of applied) {
      const c = (a.company || '').trim().toLowerCase();
      if (!c) continue;
      const d = a.dateApplied || '';
      const prev = map.get(c);
      if (prev === undefined || (d && d > prev)) map.set(c, d);
    }
    return map;
  }, [appliedData]);

  const filtered = useMemo(() => {
    return allJobs.filter((job) => {
      if ((job.matchScore ?? 0) < MIN_SCORE) return false; // only strong matches (>= 50)
      const isArc = archived.has(job.id);
      if (showArchived ? !isArc : isArc) return false;
      return true;
    });
  }, [allJobs, archived, showArchived]);

  // Group by collection day, newest day first; jobs within a day ranked by score.
  const groups = useMemo(() => {
    const byDate = new Map();
    for (const job of filtered) {
      const d = job.date || 'Unknown date';
      if (!byDate.has(d)) byDate.set(d, []);
      byDate.get(d).push(job);
    }
    const dates = [...byDate.keys()];
    if (!showArchived && !dates.includes(todayStr())) dates.push(todayStr());
    dates.sort((a, b) => b.localeCompare(a));
    return dates.map((date) => ({
      date,
      jobs: (byDate.get(date) || []).sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1)),
    }));
  }, [filtered, showArchived]);

  const archivedCount = allJobs.filter((j) => archived.has(j.id)).length;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        {/* Active / Archived toggle */}
        <div className="inline-flex overflow-hidden rounded-md border border-slate-300 text-sm">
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
        <button className="btn-secondary whitespace-nowrap" onClick={() => refetch()} disabled={isFetching}>
          {isFetching ? 'Refreshing…' : '↻ Refresh'}
        </button>
      </div>

      {isLoading && <Spinner label={`Loading ${source} matches…`} />}

      {!isLoading && showArchived && groups.every((g) => g.jobs.length === 0) && (
        <p className="text-sm text-slate-400">No archived jobs yet.</p>
      )}

      {!isLoading &&
        groups.map((group) => (
          <section key={group.date} className="mb-8">
            <h3 className="mb-3 flex items-center gap-2 border-b border-slate-200 pb-1.5 text-sm font-semibold text-slate-700">
              <span>📅 {dayLabel(group.date)}</span>
              {group.jobs.length > 0 && (
                <span className="text-xs font-normal text-slate-400">
                  {group.jobs.length} job{group.jobs.length === 1 ? '' : 's'}
                </span>
              )}
            </h3>

            {group.jobs.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                {isError
                  ? `No data found — couldn't load the feed (${error?.message || 'error'}).`
                  : 'No data found for this day.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {group.jobs.map((job) => {
                  const company = (job.company || '').trim().toLowerCase();
                  const appliedDate = appliedByCompany.get(company);
                  return (
                    <TopMatchCard
                      key={job.id}
                      job={job}
                      appliedDate={appliedDate}
                      isApplied={appliedByCompany.has(company)}
                      isArchived={isArchived(job.id)}
                      onArchive={archive}
                      onUnarchive={unarchive}
                    />
                  );
                })}
              </div>
            )}
          </section>
        ))}
    </div>
  );
}

export default function TopMatches() {
  const [activeSource, setActiveSource] = useState('linkedin');

  return (
    <div>
      {/* Source sub-tabs */}
      <div className="mb-6 inline-flex overflow-hidden rounded-md border border-slate-300 text-sm">
        {SOURCES.map((s) => (
          <button
            key={s.key}
            className={`px-4 py-1.5 ${
              activeSource === s.key ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
            }`}
            onClick={() => setActiveSource(s.key)}
          >
            {s.label}
          </button>
        ))}
      </div>

      <TopMatchesList key={activeSource} source={activeSource} />
    </div>
  );
}
