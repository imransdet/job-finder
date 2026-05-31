import { useMutation } from '@tanstack/react-query';
import { api } from '../lib/api.js';

export function useCoverLetter() {
  return useMutation({
    mutationFn: (job) => api.generateCoverLetter({ job }),
  });
}
