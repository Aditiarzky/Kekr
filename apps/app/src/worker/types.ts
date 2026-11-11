import type { Database } from './db/index.js';

export type Bindings = {
  TURSO_DATABASE_URL: string;
  TURSO_AUTH_TOKEN: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
  SESSION_SECRET?: string;
  ASSETS: Fetcher;
};

export type AppEnv = {
  Bindings: Bindings;
  Variables: {
    db: Database;
    runnerId: string;
  };
};
