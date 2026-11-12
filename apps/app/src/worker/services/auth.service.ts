import type { Database } from "../db/index.js";
import {
  findOrCreateGoogleUser,
  updateUserPurpose,
} from "../models/user.repository.js";
import {
  createAuthorizationRequest,
  exchangeCodeForIdentity,
  readOAuthTransaction,
  validateAuthConfig,
} from "./google-oauth.service.js";
import { createSession, revokeSession } from "./session.service.js";

type AuthConfigEnv = {
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
  SESSION_SECRET?: string;
  ADMIN_EMAIL?: string;
};

export async function beginGoogleLogin(env: AuthConfigEnv) {
  requireInitialAdminEmail(env.ADMIN_EMAIL);
  const config = validateAuthConfig(env);
  return createAuthorizationRequest(config);
}

export async function completeGoogleLogin(
  db: Database,
  env: AuthConfigEnv,
  input: {
    signedTransaction?: string;
    state?: string;
    code?: string;
    providerError?: string;
  },
) {
  requireInitialAdminEmail(env.ADMIN_EMAIL);
  const config = validateAuthConfig(env);
  const transaction = await readOAuthTransaction(
    input.signedTransaction,
    input.state,
    config.sessionSecret,
  );
  if (!transaction) throw new Error("OAuth transaction is invalid or expired.");
  if (input.providerError) throw new Error("Google login was cancelled.");
  if (!input.code) throw new Error("Google authorization code is missing.");

  const identity = await exchangeCodeForIdentity(
    input.code,
    transaction.verifier,
    config,
  );
  const user = await findOrCreateGoogleUser(db, identity, env.ADMIN_EMAIL);
  return createSession(db, user.id);
}

export async function updateAccountPurpose(
  db: Database,
  account: { id: number; status: string },
  purpose: string,
) {
  if (account.status === "rejected" || account.status === "suspended") {
    throw new ProfileUpdateForbiddenError();
  }
  const updated = await updateUserPurpose(db, account.id, purpose);
  if (!updated) throw new ProfileUpdateForbiddenError();
}

export class ProfileUpdateForbiddenError extends Error {}

export async function logout(db: Database, token?: string) {
  if (token) await revokeSession(db, token);
}

function requireInitialAdminEmail(value?: string): string {
  const email = value?.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(
      "ADMIN_EMAIL must be configured with a valid email address.",
    );
  }
  return email;
}
