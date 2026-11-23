import { useQuery } from '@tanstack/react-query';
import { fetchDatabaseHealth } from '../services/health.api.js';

export function useDatabaseHealth() {
  return useQuery({
    queryKey: ['database-health'],
    queryFn: fetchDatabaseHealth,
    retry: 1
  });
}
