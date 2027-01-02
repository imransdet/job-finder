import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';

export function useJobs() {
  return useQuery({
    queryKey: ['jobs'],
    queryFn: api.getJobs,
    select: (data) => ({ jobs: data.jobs || [], meta: data.meta || {} }),
  });
}

export function useTop5(enabled = true) {
  return useQuery({
    queryKey: ['top5'],
    queryFn: api.getTop5,
    enabled,
    staleTime: 60 * 1000,
    // While background scoring is running (or unscored jobs remain), poll so new
    // scores appear as they land.
    refetchInterval: (query) => {
      const meta = query.state.data?.meta;
      if (!meta) return false;
      return meta.scoringInProgress || meta.unscored > 0 ? 15000 : false;
    },
    select: (data) => ({ jobs: data.jobs || [], meta: data.meta || {} }),
  });
}

export function useApplyJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => api.applyJob(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['jobs'] });
      qc.invalidateQueries({ queryKey: ['top5'] });
      qc.invalidateQueries({ queryKey: ['applied'] });
    },
  });
}

export function useIgnoreJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.ignoreJob(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['jobs'] });
      qc.invalidateQueries({ queryKey: ['top5'] });
    },
  });
}
