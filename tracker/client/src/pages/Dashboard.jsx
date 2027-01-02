import { useEffect, useMemo } from 'react';
import { useTop5, useJobs } from '../hooks/useJobs.js';
import { useApplied } from '../hooks/useApplied.js';
import { useProfile } from '../hooks/useProfile.js';
import { classifySkills } from '../utils/scoreHelper.js';
import MetricCard from '../components/MetricCard.jsx';
import JobCard from '../components/JobCard.jsx';
import { Spinner, ErrorState, EmptyState, StaleBanner, Notice } from '../components/States.jsx';

const LAST_RUN_KEY = 'jt_top5_last_run';
const SIX_HOURS = 6 * 60 * 60 * 1000;

function isToday(dateStr) {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  if (isNaN(d)) return false;
  const now = new Date();
  return d.toDateString() === now.toDateString();
}

function thisWeek(dateStr) {
  if (!dateStr) return false;
  const d = new Date(dateStr);
  if (isNaN(d)) return false;
  const now = new Date();
  const diff = (now - d) / (1000 * 60 * 60 * 24);
  return diff <= 7;
}

export default function Dashboard() {
  const top5 = useTop5();
  const { data: jobsData } = useJobs();
  const { data: appliedData } = useApplied();
  const { data: profile } = useProfile();

  // Only show jobs where at least one of the candidate's skills matches the JD.
  const matchedJobs = useMemo(() => {
    const jobs = top5.data?.jobs || [];
    const skills = profile?.keySkills || [];
    return jobs.filter((j) => classifySkills(j, skills).matched.length > 0);
  }, [top5.data, profile]);

  // Auto-refresh: if last top-5 run was > 6h ago, re-trigger on load.
  useEffect(() => {
    const last = Number(localStorage.getItem(LAST_RUN_KEY) || 0);
    if (Date.now() - last > SIX_HOURS) {
      top5.refetch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (top5.data?.meta?.generatedAt) {
      localStorage.setItem(LAST_RUN_KEY, String(top5.data.meta.generatedAt));
    }
  }, [top5.data?.meta?.generatedAt]);

  const allJobs = jobsData?.jobs || [];
  const applied = appliedData?.applied || [];

  const metrics = useMemo(() => {
    const foundToday = allJobs.filter((j) => isToday(j.dateFound)).length;
    const topScore = allJobs.reduce((max, j) => {
      if ((j.status || 'New') === 'New' && j.score != null) return Math.max(max, j.score);
      return max;
    }, 0);
    const appliedThisWeek = applied.filter((a) => thisWeek(a.dateApplied)).length;
    const pending = applied.filter((a) => (a.outcome || 'Pending') === 'Pending').length;
    return { foundToday, topScore, appliedThisWeek, pending };
  }, [allJobs, applied]);

  const lastUpdated = top5.data?.meta?.generatedAt;

  return (
    <div>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricCard label="Jobs Found Today" value={metrics.foundToday} accent="brand" />
        <MetricCard label="Top Match Score" value={metrics.topScore ? `${metrics.topScore}/10` : '—'} accent="emerald" />
        <MetricCard label="Applied This Week" value={metrics.appliedThisWeek} accent="amber" />
        <MetricCard label="Pending Response" value={metrics.pending} accent="rose" />
      </div>

      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold">Today's Top Matches</h2>
          <p className="text-xs text-slate-400">
            Showing strong matches (score ≥ {top5.data?.meta?.minScore ?? 5})
            {lastUpdated && ` · updated ${new Date(lastUpdated).toLocaleTimeString()}`}
          </p>
        </div>
        <button className="btn-primary" onClick={() => top5.refetch()} disabled={top5.isFetching}>
          {top5.isFetching ? 'Refreshing…' : '↻ Refresh'}
        </button>
      </div>

      {top5.data?.meta?.stale && <StaleBanner updatedAt={top5.data.meta.updatedAt} />}
      {top5.data?.meta && (top5.data.meta.scoringInProgress || top5.data.meta.unscored > 0) && (
        <Notice>
          ⏳ Scoring {top5.data.meta.unscored} more job{top5.data.meta.unscored === 1 ? '' : 's'} in the background
          (z.ai free-tier rate limits make this gradual) — scores appear here automatically as they finish.
        </Notice>
      )}

      {top5.isLoading && <Spinner label="Loading today's matches…" />}
      {top5.isError && <ErrorState error={top5.error} onRetry={() => top5.refetch()} />}

      {top5.data && !top5.isLoading && (
        matchedJobs.length === 0 ? (
          <EmptyState
            title={
              top5.data.meta?.unscored > 0
                ? 'No strong matches yet'
                : 'No matches with overlapping skills'
            }
            hint={
              top5.data.meta?.unscored > 0
                ? 'Still scoring jobs in the background — strong matches will appear here.'
                : 'Jobs scoring below 5 or with no skill overlap are hidden. Browse everything in the All Jobs tab.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {matchedJobs.map((job) => (
              <JobCard key={job.id} job={job} />
            ))}
          </div>
        )
      )}
    </div>
  );
}
