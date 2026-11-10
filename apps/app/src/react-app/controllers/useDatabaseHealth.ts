import { useQuery } from '@tanstack/react-query';
import { fetchDatabaseHealth } from '../api/health.api.js';

export function useDatabaseHealth() {
  return useQuery({
    queryKey: ['database-health'],
    queryFn: fetchDatabaseHealth,
    retry: 1
  });
}
