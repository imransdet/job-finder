import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api.js';

// Reads the latest feed from our own backend (stored in Google Sheets after the daily
// pipeline pushes it to POST /api/ingest/top-matches). Same-origin — no CORS, stays private.
// Pass `source` ('xing' | 'linkedin') to pick which raw sheet to read from.
export function useTopMatches({ source } = {}) {
  return useQuery({
    queryKey: ['topMatches', source],
    queryFn: async () => {
      const data = await api.getTopMatches({ source });
      const jobs = (data.jobs || []).map((j, i) => ({
        ...j,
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
    staleTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}
