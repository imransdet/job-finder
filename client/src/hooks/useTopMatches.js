import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';

export function useTopMatches(params = {}) {
  return useQuery({
    queryKey: ['topMatches', params],
    queryFn: () => api.getTopMatches(params),
    select: (data) => ({
      jobs: data.jobs || [],
      meta: data.meta || {},
    }),
  });
}

export function useApplyTopMatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => api.applyTopMatch(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['topMatches'] });
      qc.invalidateQueries({ queryKey: ['applied'] });
    },
  });
}