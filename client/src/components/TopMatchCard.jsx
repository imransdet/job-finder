import { useState } from 'react';
import { useApplyTopMatch } from '../hooks/useTopMatches.js';
import { useToast } from './Toast.jsx';

export default function TopMatchCard({ job }) {
  const toast = useToast();
  const applyMut = useApplyTopMatch();
  const [applied, setApplied] = useState(false);

  const formatDate = (iso) => {
    if (!iso) return null;
    const d = new Date(iso);
    if (isNaN(d)) return iso;
    const diffMs = Date.now() - d.getTime();
    const mins = Math.round(diffMs / 60000);
    let rel;
    if (mins < 1) rel = 'just now';
    else if (mins < 60) rel = `${mins}m ago`;
    else if (mins < 60 * 24) rel = `${Math.round(mins / 60)}h ago`;
    else if (mins < 60 * 24 * 30) rel = `${Math.round(mins / (60 * 24))}d ago`;
    else rel = `${Math.round(mins / (60 * 24 * 30))}mo ago`;
    return {
      abs: d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }),
      rel,
    };
  };

  const posted = formatDate(job.posted);

  const handleApply = () => {
    applyMut.mutate(
      {
        id: job.id,
        payload: {
          title: job.title,
          company: job.company,
          url: job.url,
          location: job.location,
          workplace: job.workplace,
          employmentType: job.employmentType,
          salary: job.salary,
          source: job.source || 'Arbeitnow',
        },
      },
      {
        onSuccess: () => {
          setApplied(true);
          toast.success(`"${job.title}" moved to Applied`);
        },
        onError: (e) => toast.error(e.message),
      }
    );
  };

  return (
    <div className={`card p-4 ${applied ? 'opacity-60' : ''}`}>
      {/* Header: Source badge + Posted date */}
      <div className="flex items-center justify-between gap-2">
        <span className="badge bg-indigo-600 text-white">{job.source || 'Arbeitnow'}</span>
        {posted && (
          <span className="text-right text-xs text-slate-400" title={`Posted ${posted.abs}`}>
            <span className="block font-medium text-slate-500">Posted {posted.rel}</span>
            <span className="block">{posted.abs}</span>
          </span>
        )}
      </div>

      {/* Title + Company + Location */}
      <h3 className="mt-2 text-lg font-bold leading-tight text-slate-900">
        {job.url ? (
          <a href={job.url} target="_blank" rel="noopener noreferrer" className="hover:text-brand-600 hover:underline">
            {job.title}
          </a>
        ) : (
          job.title
        )}
      </h3>
      <p className="mt-0.5 text-sm">
        <span className="font-semibold text-slate-800">{job.company}</span>
        {job.location && <span className="text-slate-300"> • </span>}
        {job.location && <span className="font-medium text-brand-600">📍 {job.location}</span>}
      </p>

      {/* Tags: Workplace, Employment Type, Salary */}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {job.workplace && (
          <span className={`badge ${job.workplace === 'Remote' ? 'bg-emerald-50 text-emerald-700' : job.workplace === 'Hybrid' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>
            {job.workplace}
          </span>
        )}
        {job.employmentType && <span className="badge bg-indigo-50 text-indigo-700">{job.employmentType}</span>}
        {job.salary && <span className="badge bg-emerald-50 text-emerald-700">💶 {job.salary}</span>}
      </div>

      {/* Tags from external source */}
      {job.tags && job.tags.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {job.tags.slice(0, 8).map((tag, i) => (
            <span key={i} className="tag bg-slate-100 text-slate-600">{tag}</span>
          ))}
          {job.tags.length > 8 && <span className="tag bg-slate-100 text-slate-400">+{job.tags.length - 8}</span>}
        </div>
      )}

      {/* Actions */}
      <div className="mt-4 flex flex-wrap gap-2">
        {applied ? (
          <button className="btn-success" disabled>
            Applied ✓
          </button>
        ) : (
          <button
            className="btn-primary flex items-center gap-1.5"
            onClick={handleApply}
            disabled={applyMut.isPending}
          >
            {applyMut.isPending ? 'Moving…' : '✓ Applied'}
          </button>
        )}

        {job.url && (
          <a
            href={job.url}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary inline-flex items-center gap-1"
          >
            View Job ↗
          </a>
        )}
      </div>
    </div>
  );
}