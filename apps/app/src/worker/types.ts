import type { Database } from "./db/index.js";

export type Bindings = {
  TURSO_DATABASE_URL: string;
  TURSO_AUTH_TOKEN: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
  SESSION_SECRET?: string;
  OPENAI_API_KEY?: string;
  ADMIN_EMAIL?: string;
  OAUTH_RATE_LIMITER?: RateLimit;
  ASSETS: Fetcher;
};

export type AppEnv = {
  Bindings: Bindings;
  Variables: {
    db: Database;
    runnerId: string;
    authUser: {
      id: number;
      email: string;
      name: string;
      role: string;
      status: string;
      purpose: string | null;
      avatar_url: string | null;
    };
  };
};
