import { createClient } from '@libsql/client/web';
import { drizzle } from 'drizzle-orm/libsql';
import * as schema from './schema.js';

export function createDatabase(url: string, authToken: string) {
  const client = createClient({ url, authToken });
  return drizzle(client, { schema });
}

export type Database = ReturnType<typeof createDatabase>;
export type DatabaseSession = Pick<
  Database,
  'all' | 'delete' | 'get' | 'insert' | 'run' | 'select' | 'update'
>;
