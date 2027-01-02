import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';

export function useApplied() {
  return useQuery({
    queryKey: ['applied'],
    queryFn: api.getApplied,
    select: (data) => ({ applied: data.applied || [], meta: data.meta || {} }),
  });
}

export function useAddApplied() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.addApplied(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['applied'] }),
  });
}

export function useUpdateApplied() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }) => api.updateApplied(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['applied'] }),
  });
}
