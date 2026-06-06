import { useQuery } from '@tanstack/react-query';

// Public, read-only feed (GitHub Pages). No auth/headers required.
const TOP_MATCHES_URL = 'https://imransdet.github.io/job-finder/top-matches.json';

export function useTopMatches() {
  return useQuery({
    queryKey: ['topMatches'],
    queryFn: async () => {
      const res = await fetch(TOP_MATCHES_URL, { cache: 'no-cache' });
      if (res.status === 404) {
        throw new Error('The top-matches feed is not published yet (404). Enable GitHub Pages and run the pipeline once.');
      }
      if (!res.ok) throw new Error(`Failed to load top matches (HTTP ${res.status})`);
      const data = await res.json();
      const jobs = (data.jobs || []).map((j, i) => ({
        ...j,
        // Stable id for archiving / keys (prefer URL).
        id: j.url || `${(j.company || '').toLowerCase()}::${(j.title || '').toLowerCase()}::${j.rank ?? i}`,
      }));
      return {
        jobs,
        meta: {
          generatedAt: data.generatedAt,
          location: data.location,
          sincePeriod: data.sincePeriod,
          count: data.count ?? jobs.length,
        },
      };
    },
    staleTime: 30 * 60 * 1000, // feed updates ~once/day
    refetchOnWindowFocus: false,
  });
}
