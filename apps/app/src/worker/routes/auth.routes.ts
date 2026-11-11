import { getCookie, deleteCookie, setCookie } from "hono/cookie";
import { Hono } from "hono";
import type { Context } from "hono";
import { eq } from "drizzle-orm";
import { createDatabase } from "../db/index.js";
import { sessions, users } from "../db/schema.js";
import {
  createSession,
  hashSessionToken,
  setSessionCookie,
} from "../services/session.service.js";
import {
  createAuthorizationRequest,
  exchangeCodeForIdentity,
  OAUTH_TRANSACTION_COOKIE,
  readOAuthTransaction,
  validateAuthConfig,
} from "../services/google-oauth.service.js";
import type { AppEnv } from "../types.js";

export const authRoutes = new Hono<AppEnv>();

authRoutes.get("/google", async (c) => {
  let config;
  try {
    config = validateAuthConfig(c.env);
  } catch {
    return loginFailure(c);
  }

  const transaction = await createAuthorizationRequest(config);
  setCookie(c, OAUTH_TRANSACTION_COOKIE, transaction.signedTransaction, {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
    maxAge: transaction.maxAge,
  });
  c.header("Cache-Control", "no-store");
  return c.redirect(transaction.authorizationUrl, 302);
});

authRoutes.get("/google/callback", async (c) => {
  const signedTransaction = getCookie(c, OAUTH_TRANSACTION_COOKIE);
  deleteCookie(c, OAUTH_TRANSACTION_COOKIE, {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
  });
  c.header("Cache-Control", "no-store");

  let config;
  try {
    config = validateAuthConfig(c.env);
  } catch {
    return loginFailure(c);
  }

  const state = c.req.query("state");
  const code = c.req.query("code");
  const transaction = await readOAuthTransaction(
    signedTransaction,
    state,
    config.sessionSecret,
  );
  if (!transaction) return loginFailure(c);
  if (c.req.query("error")) return loginFailure(c);
  if (!code) return loginFailure(c);

  let identity;
  try {
    identity = await exchangeCodeForIdentity(
      code,
      transaction.verifier,
      config,
    );
  } catch {
    return loginFailure(c);
  }

  if (!c.env.TURSO_DATABASE_URL || !c.env.TURSO_AUTH_TOKEN) {
    return loginFailure(c);
  }

  try {
    const db = createDatabase(c.env.TURSO_DATABASE_URL, c.env.TURSO_AUTH_TOKEN);
    let user = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.googleSub, identity.sub))
      .get();
    if (!user) {
      try {
        user = await db
          .insert(users)
          .values({
            googleSub: identity.sub,
            email: identity.email,
            name: identity.name,
            avatarUrl: identity.picture,
          })
          .returning({ id: users.id })
          .get();
      } catch {
        // Concurrent callbacks for one Google account can race at the unique constraint.
        user = await db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.googleSub, identity.sub))
          .get();
        if (!user) return loginFailure(c);
      }
    }

    const session = await createSession(db, user.id);
    setSessionCookie(c, session.token);
    return c.redirect("/", 302);
  } catch {
    return loginFailure(c);
  }
});

function loginFailure(c: Context<AppEnv>) {
  c.header("Cache-Control", "no-store");
  return c.redirect("/login?error=login_failed", 302);
}

authRoutes.get("/me", async (c) => {
  const db = createDatabase(c.env.TURSO_DATABASE_URL, c.env.TURSO_AUTH_TOKEN);
  const sessionToken = getCookie(c, "__Host-umkm_session");
  if (!sessionToken) {
    return c.json({ error: "No session token found." }, 401);
  }

  const session = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      status: users.status,
    })
    .from(users)
    .innerJoin(sessions, eq(users.id, sessions.userId))
    .where(eq(sessions.id, await hashSessionToken(sessionToken)))
    .get();

  if (!session) {
    return c.json({ error: "Invalid session token." }, 401);
  }

  return c.json({
    id: session.id,
    email: session.email,
    name: session.name,
    role: session.role,
    status: session.status,
  });
});
