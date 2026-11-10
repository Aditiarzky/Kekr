import type { Database } from './db/index.js';

export type Bindings = {
  TURSO_DATABASE_URL: string;
  TURSO_AUTH_TOKEN: string;
  ASSETS: Fetcher;
};

export type AppEnv = {
  Bindings: Bindings;
  Variables: {
    db: Database;
    runnerId: string;
  };
};
