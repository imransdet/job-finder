import { useState, useMemo, useEffect } from 'react';
import JobCard from './JobCard.jsx';
import { EmptyState } from './States.jsx';
import { sortByScoreDesc } from '../utils/scoreHelper.js';

const PER_PAGE = 10;

// Paginated, score-sorted list of jobs (10 per page).
export default function JobList({ jobs }) {
  const [page, setPage] = useState(1);
  const sorted = useMemo(() => sortByScoreDesc(jobs), [jobs]);
  const totalPages = Math.max(1, Math.ceil(sorted.length / PER_PAGE));

  useEffect(() => {
    setPage(1);
  }, [jobs.length]);

  if (sorted.length === 0) {
    return <EmptyState title="No jobs match" hint="Try adjusting or resetting the filters." />;
  }

  const start = (page - 1) * PER_PAGE;
  const pageJobs = sorted.slice(start, start + PER_PAGE);

  return (
    <div>
      <p className="mb-3 text-sm text-slate-500">{sorted.length} jobs</p>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {pageJobs.map((job) => (
          <JobCard key={job.id} job={job} />
        ))}
      </div>

      {totalPages > 1 && (
        <div className="mt-6 flex items-center justify-center gap-3">
          <button className="btn-secondary" disabled={page === 1} onClick={() => setPage((p) => p - 1)}>
            ← Prev
          </button>
          <span className="text-sm text-slate-500">
            Page {page} of {totalPages}
          </span>
          <button className="btn-secondary" disabled={page === totalPages} onClick={() => setPage((p) => p + 1)}>
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
