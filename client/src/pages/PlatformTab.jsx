import { useState, useMemo } from 'react';
import { useJobs } from '../hooks/useJobs.js';
import FilterBar, { DEFAULT_FILTERS, applyFilters } from '../components/FilterBar.jsx';
import JobList from '../components/JobList.jsx';
import { Spinner, ErrorState, StaleBanner } from '../components/States.jsx';

// Reused by LinkedIn / Xing / StepStone tabs. `platform` pre-filters by the Platform column.
export default function PlatformTab({ platform }) {
  const { data, isLoading, isError, error, refetch } = useJobs();
  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS });

  const jobs = useMemo(() => {
    const all = data?.jobs || [];
    const byPlatform = all.filter((j) => (j.platform || '').toLowerCase() === platform.toLowerCase());
    return applyFilters(byPlatform, filters);
  }, [data, platform, filters]);

  return (
    <div>
      <h2 className="mb-4 text-xl font-bold">{platform} Jobs</h2>
      {data?.meta?.stale && <StaleBanner updatedAt={data.meta.updatedAt} />}
      <FilterBar filters={filters} onChange={setFilters} />
      {isLoading && <Spinner />}
      {isError && <ErrorState error={error} onRetry={refetch} />}
      {data && !isLoading && <JobList jobs={jobs} />}
    </div>
  );
}
