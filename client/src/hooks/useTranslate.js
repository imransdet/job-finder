import { useMutation } from '@tanstack/react-query';
import { api } from '../lib/api.js';

export function useTranslate() {
  return useMutation({
    mutationFn: (text) => api.translate(text),
  });
}
