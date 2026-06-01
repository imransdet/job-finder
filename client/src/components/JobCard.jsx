import { useState } from 'react';
import { scoreColor, scoreLabel, platformColor, workMode, formatPosted, classifySkills } from '../utils/scoreHelper.js';
import { useApplyJob, useIgnoreJob } from '../hooks/useJobs.js';
import { useCoverLetter } from '../hooks/useCoverLetter.js';
import { useProfile } from '../hooks/useProfile.js';
import { useToast } from './Toast.jsx';
import CoverLetterModal from './CoverLetterModal.jsx';
import JobDescriptionModal from './JobDescriptionModal.jsx';

function Tags({ items, className }) {
  if (!items || items.length === 0) return <span className="text-xs text-slate-400">—</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((t, i) => (
        <span key={i} className={`tag ${className}`}>
          {t}
        </span>
      ))}
    </div>
  );
}

export default function JobCard({ job }) {
  const toast = useToast();
  const { data: profile } = useProfile();
  const applyMut = useApplyJob();
  const ignoreMut = useIgnoreJob();
  const coverMut = useCoverLetter();

  const [status, setStatus] = useState(job.status || 'New');
  const [coverOpen, setCoverOpen] = useState(false);
  const [jdOpen, setJdOpen] = useState(false);
  const [letter, setLetter] = useState('');

  const mode = job.workplace || workMode(job);
  const posted = formatPosted(job.posted);
  const { matched, gap } = classifySkills(job, profile?.keySkills || []);
  const isApplied = status === 'Applied';
  const isIgnored = status === 'Ignored';

  const doApply = () => {
    applyMut.mutate(
      { id: job.id, payload: { coverLetter: letter } },
      {
        onSuccess: () => {
          setStatus('Applied');
          toast.success(`Marked "${job.title}" as applied`);
        },
        onError: (e) => toast.error(e.message),
      }
    );
  };

  const doIgnore = () => {
    ignoreMut.mutate(job.id, {
      onSuccess: () => {
        setStatus('Ignored');
        toast.info(`"${job.title}" marked Not Relevant`);
      },
      onError: (e) => toast.error(e.message),
    });
  };

  const generateCover = () => {
    setCoverOpen(true);
    coverMut.mutate(job, {
      onSuccess: (data) => setLetter(data.coverLetter),
      onError: (e) => toast.error(`Cover letter failed: ${e.message}`),
    });
  };

  const openAndConfirmApply = () => {
    if (job.url) window.open(job.url, '_blank', 'noopener');
    // Defer the confirm slightly so the new tab opens first.
    setTimeout(() => {
      if (window.confirm('Did you apply?')) doApply();
    }, 300);
  };

  return (
    <div className={`card p-4 ${isIgnored ? 'opacity-60' : ''}`}>
      {/* Top row: platform, score, date */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className={`badge ${platformColor(job.platform)}`}>{job.platform || 'Other'}</span>
          <span className={`badge ${scoreColor(job.score)}`}>{scoreLabel(job.score)}</span>
        </div>
        {posted ? (
          <span className="text-right text-xs text-slate-400" title={`Posted ${posted.abs}`}>
            <span className="block font-medium text-slate-500">Posted {posted.rel}</span>
            <span className="block">{posted.abs}</span>
          </span>
        ) : (
          <span className="text-xs text-slate-400">{job.dateFound}</span>
        )}
      </div>

      {/* Title + company / location (distinct colors) */}
      <h3 className="mt-2 text-lg font-bold leading-tight text-slate-900">{job.title}</h3>
      <p className="mt-0.5 text-sm">
        <span className="font-semibold text-slate-800">{job.company}</span>
        {job.location && <span className="text-slate-300"> • </span>}
        {job.location && <span className="font-medium text-brand-600">📍 {job.location}</span>}
      </p>

      {/* Type / salary / workplace badges */}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {mode && <span className="badge bg-slate-100 text-slate-600">{mode}</span>}
        {job.employmentType && <span className="badge bg-indigo-50 text-indigo-700">{job.employmentType}</span>}
        {job.salary && <span className="badge bg-emerald-50 text-emerald-700">💶 {job.salary}</span>}
      </div>

      {/* Skills */}
      <div className="mt-3 space-y-2">
        <div>
          <p className="mb-1 text-xs font-medium text-slate-500">Skill Matches</p>
          <Tags items={matched} className="bg-emerald-100 text-emerald-700" />
        </div>
        <div>
          <p className="mb-1 text-xs font-medium text-slate-500">Skills Gap</p>
          <Tags items={gap} className="bg-orange-100 text-orange-700" />
        </div>
        {job.reasons?.length > 0 && (
          <details className="text-xs text-slate-500">
            <summary className="cursor-pointer select-none font-medium">Why this match</summary>
            <ul className="mt-1 list-disc pl-4">
              {job.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {/* Actions */}
      <div className="mt-4 flex flex-wrap gap-2">
        {isApplied ? (
          <button className="btn-success" disabled>
            Applied ✓
          </button>
        ) : (
          <button className="btn-secondary" onClick={doApply} disabled={applyMut.isPending || isIgnored}>
            {applyMut.isPending ? 'Saving…' : 'Mark Applied'}
          </button>
        )}

        {isIgnored ? (
          <button className="btn-muted" disabled>
            Ignored
          </button>
        ) : (
          <button className="btn-ghost" onClick={doIgnore} disabled={ignoreMut.isPending || isApplied}>
            Not Relevant
          </button>
        )}

        {job.description && (
          <button className="btn-ghost" onClick={() => setJdOpen(true)}>
            Full JD
          </button>
        )}

        <button className="btn-secondary" onClick={generateCover}>
          Generate Cover Letter
        </button>

        {job.url && (
          <button className="btn-primary" onClick={openAndConfirmApply}>
            Apply →
          </button>
        )}
      </div>

      <CoverLetterModal
        open={coverOpen}
        onClose={() => setCoverOpen(false)}
        job={job}
        letter={letter}
        profile={profile}
        loading={coverMut.isPending}
        error={coverMut.isError ? coverMut.error : null}
        onRetry={generateCover}
      />

      <JobDescriptionModal open={jdOpen} onClose={() => setJdOpen(false)} job={job} />
    </div>
  );
}
