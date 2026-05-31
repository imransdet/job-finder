import { useState, useMemo } from 'react';
import { useJobs } from '../hooks/useJobs.js';
import FilterBar, { DEFAULT_FILTERS, applyFilters } from '../components/FilterBar.jsx';
import JobList from '../components/JobList.jsx';
import { Spinner, ErrorState, StaleBanner } from '../components/States.jsx';

export default function AllJobs() {
  const { data, isLoading, isError, error, refetch } = useJobs();
  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS });

  const jobs = useMemo(() => applyFilters(data?.jobs || [], filters), [data, filters]);

  return (
    <div>
      <h2 className="mb-4 text-xl font-bold">All Jobs</h2>
      {data?.meta?.stale && <StaleBanner updatedAt={data.meta.updatedAt} />}
      <FilterBar filters={filters} onChange={setFilters} showPlatform />
      {isLoading && <Spinner />}
      {isError && <ErrorState error={error} onRetry={refetch} />}
      {data && !isLoading && <JobList jobs={jobs} />}
    </div>
  );
}
