import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api.js';

export function useProfile() {
  return useQuery({
    queryKey: ['profile'],
    queryFn: api.getProfile,
    select: (data) => data.profile,
    staleTime: 10 * 60 * 1000,
  });
}

export function useUpdateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (profile) => api.updateProfile(profile),
    onSuccess: (data) => {
      qc.setQueryData(['profile'], data);
      qc.invalidateQueries({ queryKey: ['profile'] });
    },
  });
}
