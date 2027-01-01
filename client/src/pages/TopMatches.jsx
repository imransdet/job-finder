import { useEffect, useState, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTopMatches } from '../hooks/useTopMatches.js';
import { useApplied } from '../hooks/useApplied.js';
import { useArchive } from '../hooks/useArchive.js';
import TopMatchCard from '../components/TopMatchCard.jsx';
import { Spinner } from '../components/States.jsx';
import { findApplied, mergeDuplicates } from '../utils/jobMatch.js';

// YYYY-MM-DD in the viewer's timezone (toISOString would give the UTC day).
function localDateStr(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const todayStr = () => localDateStr(new Date());

// Local day a job was collected; falls back to the feed's date when there is no timestamp.
function collectionDay(job) {
  const d = job.scrapedAt ? new Date(job.scrapedAt) : null;
  return d && !isNaN(d) ? localDateStr(d) : job.date || 'Unknown date';
}

const MIN_SCORE = 50;

// "3 hours ago" / "2 days ago" — freshness label for the feed's generatedAt.
function timeAgo(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (isNaN(d)) return null;
  const diffMs = Date.now() - d.getTime();
  const mins = Math.max(1, Math.round(diffMs / 60000));
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

// "Today — Sat, 7 Jun 2026" / "Yesterday — …" / "Fri, 6 Jun 2026"
function dayLabel(dateStr) {
  const d = new Date(`${dateStr}T00:00:00`);
  if (isNaN(d)) return dateStr || 'Unknown date';
  const today = todayStr();
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const yesterday = localDateStr(y);
  const pretty = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  if (dateStr === today) return `Today — ${pretty}`;
  if (dateStr === yesterday) return `Yesterday — ${pretty}`;
  return pretty;
}

// Archive key is scoped to the collection day, not just the job URL — so archiving a
// posting only hides it for that day. When the same job reappears in a future day's
// scrape (new "date"), it's treated as a fresh entry and shows up again automatically.
function archiveKeyFor(job) {
  return `${job.id}::${job.date || 'nodate'}`;
}

// LinkedIn first (default), then Xing, Glassdoor, StepStone.
const SOURCES = [
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'xing', label: 'Xing' },
  { key: 'glassdoor', label: 'Glassdoor' },
  { key: 'stepstone', label: 'StepStone' },
];

// Remembered for the session, so returning from "Check Duplicate" lands on the same source.
const SOURCE_KEY = 'jt_topmatches_source';
function savedSource() {
  const key = sessionStorage.getItem(SOURCE_KEY);
  return SOURCES.some((s) => s.key === key) ? key : 'linkedin';
}

export default function TopMatches() {
  // Set by "Back to job" on the Applied page: which card to show, and the view it was in.
  const location = useLocation();
  const navigate = useNavigate();
  const [focus] = useState(location.state?.focus);
  const [focusedId, setFocusedId] = useState(focus?.jobId);

  const [activeSource, setActiveSource] = useState(focus?.source || savedSource);
  const [showArchived, setShowArchived] = useState(Boolean(focus?.showArchived));
  const [showLowScores, setShowLowScores] = useState(Boolean(focus?.showLowScores));

  useEffect(() => {
    if (!focus) return undefined;
    navigate('.', { replace: true, state: null }); // a reload should not jump here again
    const timer = setTimeout(() => setFocusedId(undefined), 3000);
    return () => clearTimeout(timer);
  }, []);

  const { data, isLoading, isError, error, refetch, isFetching } = useTopMatches({ source: activeSource });
  const { data: appliedData } = useApplied();
  const { archived, archive, unarchive, isArchived } = useArchive();

  const allJobs = data?.jobs || [];

  const applied = appliedData?.applied || [];

  const filtered = useMemo(() => {
    return allJobs.filter((job) => {
      const isArc = archived.has(archiveKeyFor(job));
      if (showArchived ? !isArc : isArc) return false;
      return true;
    });
  }, [allJobs, archived, showArchived]);

  // Group by local collection day, newest day first; jobs within a day ranked by score.
  // Low scores are counted per day so an empty day can say why it is empty.
  const groups = useMemo(() => {
    const byDate = new Map();
    for (const job of filtered) {
      const d = collectionDay(job);
      if (!byDate.has(d)) byDate.set(d, { jobs: [], lowCount: 0 });
      byDate.get(d).jobs.push(job);
    }
    for (const group of byDate.values()) {
      const unique = mergeDuplicates(group.jobs);
      const isLow = (job) => (job.matchScore ?? 0) < MIN_SCORE;
      group.lowCount = unique.filter(isLow).length;
      group.jobs = unique.filter((job) => !isLow(job) || showLowScores || showArchived);
    }
    const dates = [...byDate.keys()];
    if (!showArchived && !dates.includes(todayStr())) dates.push(todayStr());
    dates.sort((a, b) => b.localeCompare(a));
    return dates.map((date) => ({
      date,
      lowCount: byDate.get(date)?.lowCount ?? 0,
      jobs: (byDate.get(date)?.jobs || []).sort((a, b) => (b.matchScore ?? -1) - (a.matchScore ?? -1)),
    }));
  }, [filtered, showArchived, showLowScores]);

  const archivedCount = allJobs.filter((j) => archived.has(archiveKeyFor(j))).length;
  const freshness = timeAgo(data?.meta?.generatedAt);
  const activeSourceLabel = SOURCES.find((s) => s.key === activeSource)?.label || activeSource;

  return (
    // Pull up to cancel the shared <main> top padding — this page has no heading,
    // so that padding otherwise shows as an empty gap under the nav bar.
    <div className="-mt-6 flex flex-col gap-5 sm:flex-row">
      {/* Sidebar: source + view controls, grouped with visible labels on every screen size */}
      <aside className="flex flex-col gap-4 sm:w-40 sm:flex-shrink-0">
        <div>
          <p className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Source</p>
          <div className="flex flex-row flex-wrap gap-1.5 sm:flex-col sm:gap-1">
            {SOURCES.map((s) => (
              <button
                key={s.key}
                className={`rounded-md px-3 py-2 text-left text-sm font-medium transition-colors ${
                  activeSource === s.key ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
                onClick={() => {
                  setActiveSource(s.key);
                  sessionStorage.setItem(SOURCE_KEY, s.key);
                  setShowLowScores(false);
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">View</p>
          <div className="flex flex-row flex-wrap gap-1.5 sm:flex-col sm:gap-1">
            <button
              className={`rounded-md px-3 py-2 text-left text-sm font-medium transition-colors ${
                !showArchived ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
              onClick={() => setShowArchived(false)}
            >
              Active
            </button>
            <button
              className={`rounded-md px-3 py-2 text-left text-sm font-medium transition-colors ${
                showArchived ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
              onClick={() => setShowArchived(true)}
            >
              Archived ({archivedCount})
            </button>
          </div>
        </div>
      </aside>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <div className="mb-4 flex items-center justify-between gap-3">
          <p className="text-xs text-slate-400">
            {isLoading
              ? 'Loading…'
              : freshness
              ? `Last updated ${freshness}`
              : 'No feed data yet for this source'}
          </p>
          <button className="btn-secondary whitespace-nowrap" onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? 'Refreshing…' : '↻ Refresh'}
          </button>
        </div>

        {isLoading && <Spinner label={`Loading ${activeSource} matches…`} />}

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
                    : group.lowCount > 0
                    ? `${group.lowCount} ${activeSourceLabel} job${group.lowCount === 1 ? '' : 's'} found, ${
                        group.lowCount === 1 ? '' : 'all '
                      }below ${MIN_SCORE}% match.`
                    : `No ${activeSourceLabel} jobs found for this day.`}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {group.jobs.map((job) => {
                    const info = findApplied(job, applied);
                    const archiveKeys = [job, ...job.similar].map(archiveKeyFor);
                    return (
                      <TopMatchCard
                        key={job.id}
                        job={job}
                        focused={job.id === focusedId}
                        returnTo={{ jobId: job.id, source: activeSource, showArchived, showLowScores }}
                        appliedMatchType={info.matchType}
                        appliedDate={info.date}
                        appliedTitle={info.title}
                        isArchived={isArchived(archiveKeys[0])}
                        onArchive={() => archiveKeys.forEach(archive)}
                        onUnarchive={() => archiveKeys.forEach(unarchive)}
                      />
                    );
                  })}
                </div>
              )}

              {!showArchived && group.lowCount > 0 && (
                <div className="mt-3 text-center">
                  <button className="btn-secondary" onClick={() => setShowLowScores((v) => !v)}>
                    {showLowScores ? 'Hide' : 'Show'} {group.lowCount} below {MIN_SCORE}%
                  </button>
                </div>
              )}
            </section>
          ))}
      </div>
    </div>
  );
}
