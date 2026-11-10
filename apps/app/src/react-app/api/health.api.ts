import type { DatabaseHealth } from '../models/database-health.js';

export async function fetchDatabaseHealth(): Promise<DatabaseHealth> {
  const response = await fetch('/api/health/database');
  const result = await response.json() as DatabaseHealth;
  if (!response.ok) {
    throw new Error(result.status === 'error' ? result.database : 'database_health_failed');
  }
  return result;
}
