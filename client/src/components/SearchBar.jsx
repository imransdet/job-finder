import { useState, useMemo, useRef, useEffect } from 'react';
import { useJobs } from '../hooks/useJobs.js';
import { scoreColor, scoreLabel } from '../utils/scoreHelper.js';
import Modal from './Modal.jsx';
import JobCard from './JobCard.jsx';

export default function SearchBar() {
  const { data } = useJobs();
  const jobs = data?.jobs || [];
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const ref = useRef(null);

  useEffect(() => {
    const onClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  const results = useMemo(() => {
    if (!q.trim()) return [];
    const term = q.toLowerCase();
    return jobs
      .filter((j) => `${j.title} ${j.company} ${j.description} ${j.location}`.toLowerCase().includes(term))
      .slice(0, 8);
  }, [q, jobs]);

  return (
    <div className="relative w-full max-w-md" ref={ref}>
      <input
        className="input"
        placeholder="Search all jobs…"
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
      />
      {open && results.length > 0 && (
        <div className="absolute z-30 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
          {results.map((job) => (
            <button
              key={job.id}
              className="flex w-full items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-left text-sm hover:bg-slate-50 last:border-0"
              onClick={() => {
                setSelected(job);
                setOpen(false);
              }}
            >
              <span className="min-w-0">
                <span className="block truncate font-medium text-slate-800">{job.title}</span>
                <span className="block truncate text-xs text-slate-500">
                  {[job.company, job.platform].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className={`badge shrink-0 ${scoreColor(job.score)}`}>{scoreLabel(job.score)}</span>
            </button>
          ))}
        </div>
      )}
      {open && q.trim() && results.length === 0 && (
        <div className="absolute z-30 mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-3 text-sm text-slate-500 shadow-lg">
          No matches
        </div>
      )}

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title="Job" wide>
        {selected && <JobCard job={selected} />}
      </Modal>
    </div>
  );
}
