import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAddApplied } from '../hooks/useApplied.js';
import { useToast } from './Toast.jsx';
import { dynamicPostedLabel } from '../utils/timeUtils.js';

function scoreColor(score) {
  if (score == null) return 'bg-slate-100 text-slate-500';
  if (score >= 80) return 'bg-emerald-100 text-emerald-700';
  if (score >= 60) return 'bg-amber-100 text-amber-700';
  if (score >= 40) return 'bg-orange-100 text-orange-700';
  return 'bg-rose-100 text-rose-700';
}

// Compact buttons, so the whole action row fits on one line.
const SMALL = 'gap-1 whitespace-nowrap px-1.5 py-1.5 text-xs tracking-tight sm:px-2.5 sm:tracking-normal';

function ArchiveIcon({ restore = false }) {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 3.5h15v3.5h-15zM4 7v9.5h12V7" />
      <path d={restore ? 'M10 14V9.5M8 11.5l2-2 2 2' : 'M10 9.5V14M8 12l2 2 2-2'} />
    </svg>
  );
}

// Small clipboard icon beside the title; turns into a tick once the URL is copied.
function CopyUrlButton({ url }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      toast.error('Could not copy the job URL');
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      title={copied ? 'Copied' : 'Copy job URL'}
      aria-label={copied ? 'Job URL copied' : 'Copy job URL'}
      className={`ml-1 inline-flex rounded p-1 align-middle transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500/40 ${
        copied ? 'text-emerald-600' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
      }`}
    >
      <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {copied ? (
          <path d="M4 10.5l4 4 8-9" />
        ) : (
          <path d="M7.5 4H5v13h10V4h-2.5M7.5 2.5h5v3h-5z" />
        )}
      </svg>
    </button>
  );
}

function platformFromUrl(url) {
  const u = (url || '').toLowerCase();
  if (u.includes('linkedin')) return 'LinkedIn';
  if (u.includes('xing')) return 'Xing';
  if (u.includes('glassdoor')) return 'Glassdoor';
  if (u.includes('stepstone')) return 'StepStone';
  if (u.includes('arbeitnow')) return 'Arbeitnow';
  return 'Other';
}

function fmtDate(d) {
  if (!d) return '';
  const dt = new Date(d);
  return isNaN(dt) ? d : dt.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function TopMatchCard({
  job,
  isArchived,
  appliedMatchType = 'none', // 'exact' | 'company' | 'none'
  appliedDate,
  appliedTitle,
  onArchive,
  onUnarchive,
  focused = false, // scroll to and highlight this card (returning from "Check Duplicate")
  returnTo, // passed to the Applied page so it can offer "Back to job"
}) {
  const toast = useToast();
  const navigate = useNavigate();
  const cardRef = useRef(null);
  useEffect(() => {
    if (focused) cardRef.current?.scrollIntoView({ block: 'center' });
  }, [focused]);
  const addMut = useAddApplied();
  // Once the user clicks "Mark Applied" here, treat it as an exact match immediately.
  const [localApplied, setLocalApplied] = useState(null);
  const matchType = localApplied ? 'exact' : appliedMatchType;
  const displayDate = localApplied ? localApplied.date : appliedDate;
  const platform = platformFromUrl(job.url);
  const postedLabel = dynamicPostedLabel(job.posted, job.date || job.scrapedAt);

  const handleApply = () => {
    addMut.mutate(
      { company: job.company, title: job.title, platform },
      {
        onSuccess: () => {
          setLocalApplied({ date: new Date().toISOString().slice(0, 10) });
          toast.success(`"${job.title}" added to Applied`);
        },
        onError: (e) => toast.error(e.message),
      }
    );
  };

  return (
    <div
      ref={cardRef}
      className={`card p-3 transition-shadow duration-700 sm:p-4 ${isArchived ? 'opacity-60' : ''} ${
        focused ? 'ring-2 ring-brand-500' : ''
      }`}
    >
      {/* Header: rank + match score + posted */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {job.rank != null && <span className="badge bg-slate-800 text-white">#{job.rank}</span>}
          {job.matchScore != null && (
            <span className={`badge ${scoreColor(job.matchScore)}`}>{job.matchScore}% match</span>
          )}
          <span className="badge bg-indigo-50 text-indigo-700">{platform}</span>
        </div>
        {postedLabel && <span className="text-xs text-slate-400">Posted {postedLabel}</span>}
      </div>

      {/* Title + company + location */}
      <h3 className="mt-2 text-lg font-bold leading-tight text-slate-900">
        {job.url ? (
          <a href={job.url} target="_blank" rel="noopener noreferrer" className="hover:text-brand-600 hover:underline">
            {job.title}
          </a>
        ) : (
          job.title
        )}
        {job.url && <CopyUrlButton url={job.url} />}
      </h3>
      <p className="mt-0.5 break-words text-sm">
        <span className="font-semibold text-slate-800">{job.company}</span>
        {job.location && <span className="text-slate-300"> • </span>}
        {job.location && <span className="font-medium text-brand-600">📍 {job.location}</span>}
      </p>

      {job.similar?.length > 0 && (
        <p className="mt-1 text-xs text-slate-500">
          Also listed:{' '}
          {job.similar.map((s, i) => (
            <span key={s.id}>
              {i > 0 && ', '}
              <a href={s.url} target="_blank" rel="noopener noreferrer" className="hover:text-brand-600 hover:underline">
                {s.location || s.title}
              </a>
            </span>
          ))}
        </p>
      )}

      {/* Applied-list status tag */}
      <div className="mt-2">
        {matchType === 'exact' ? (
          <span className="badge bg-red-100 text-red-700">
            ✓ Applied{displayDate ? ` on ${fmtDate(displayDate)}` : ''}
          </span>
        ) : matchType === 'company' ? (
          <span className="badge bg-amber-100 text-amber-700">
            Applied{displayDate ? ` on ${fmtDate(displayDate)}` : ''}
            {appliedTitle ? ` for ${appliedTitle}` : ''}
          </span>
        ) : (
          <span className="badge bg-slate-100 text-slate-500">Not in your applied list</span>
        )}
      </div>

      {/* Tags: workplace, type, salary */}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {job.workplace && (
          <span
            className={`badge ${
              job.workplace === 'Remote'
                ? 'bg-emerald-50 text-emerald-700'
                : job.workplace === 'Hybrid'
                ? 'bg-amber-50 text-amber-700'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {job.workplace}
          </span>
        )}
        {job.employmentType && <span className="badge bg-indigo-50 text-indigo-700">{job.employmentType}</span>}
        {job.salary && <span className="badge bg-emerald-50 text-emerald-700">💶 {job.salary}</span>}
        {job.foundVia && <span className="badge bg-slate-100 text-slate-500">via {job.foundVia}</span>}
      </div>

      {/* Match reason */}
      {job.matchReason && (
        <details className="mt-3 text-xs text-slate-500">
          <summary className="cursor-pointer select-none font-medium text-slate-600">Why this matches</summary>
          <p className="mt-1 leading-relaxed">{job.matchReason}</p>
        </details>
      )}

      {/* Actions */}
      <div className="mt-4 flex flex-wrap items-center gap-1 sm:gap-1.5">
        {matchType === 'exact' ? (
          <button className={`btn-success ${SMALL}`} disabled>
            Applied ✓
          </button>
        ) : (
          <button className={`btn-primary ${SMALL}`} onClick={handleApply} disabled={addMut.isPending}>
            {addMut.isPending ? (
              'Adding…'
            ) : (
              <>
                <span className="hidden sm:inline">✓</span>Mark Applied
              </>
            )}
          </button>
        )}

        {job.url && (
          <a href={job.url} target="_blank" rel="noopener noreferrer" className={`btn-secondary ${SMALL}`}>
            View Job<span className="hidden sm:inline">↗</span>
          </a>
        )}

        {/* Manual second check: opens Applied with this company already searched. */}
        <button
          className={`btn-secondary ${SMALL}`}
          disabled={!job.company}
          title={job.company ? `Search your applied list for ${job.company}` : 'This ad has no company name to search for'}
          onClick={() => navigate(`/applied?company=${encodeURIComponent(job.company)}`, { state: { returnTo } })}
        >
          Check Duplicate
        </button>

        {/* Icon plus label; phones show the icon only to keep the row on one line. */}
        <button
          className={`btn-secondary ${SMALL} ml-auto`}
          onClick={isArchived ? onUnarchive : onArchive}
          title={isArchived ? 'Move back to Active' : 'Hide this job (find it under Archived)'}
          aria-label={isArchived ? 'Restore' : 'Archive'}
        >
          <ArchiveIcon restore={isArchived} />
          <span className="hidden sm:inline">{isArchived ? 'Restore' : 'Archive'}</span>
        </button>
      </div>
    </div>
  );
}
