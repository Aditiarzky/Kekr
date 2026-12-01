import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Context } from "hono";
import {
  beginGoogleLogin,
  completeGoogleLogin,
  logout,
  ProfileUpdateForbiddenError,
  updateAccountPurpose,
} from "../services/auth.service.js";
import { OAUTH_TRANSACTION_COOKIE } from "../services/google-oauth.service.js";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
} from "../services/session.service.js";
import type { AppEnv } from "../types.js";

export async function googleLoginController(c: Context<AppEnv>) {
  try {
    const transaction = await beginGoogleLogin(c.env);
    setCookie(c, OAUTH_TRANSACTION_COOKIE, transaction.signedTransaction, {
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
      maxAge: transaction.maxAge,
    });
    c.header("Cache-Control", "no-store");
    return c.redirect(transaction.authorizationUrl, 302);
  } catch {
    return loginFailure(c);
  }
}

export async function googleCallbackController(c: Context<AppEnv>) {
  const signedTransaction = getCookie(c, OAUTH_TRANSACTION_COOKIE);
  deleteCookie(c, OAUTH_TRANSACTION_COOKIE, {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
  });
  c.header("Cache-Control", "no-store");

  if (!c.env.TURSO_DATABASE_URL || !c.env.TURSO_AUTH_TOKEN)
    return loginFailure(c);

  try {
    const session = await completeGoogleLogin(c.get("db"), c.env, {
      signedTransaction,
      state: c.req.query("state"),
      code: c.req.query("code"),
      providerError: c.req.query("error"),
    });
    setCookie(c, SESSION_COOKIE_NAME, session.token, {
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
      maxAge: SESSION_TTL_SECONDS,
    });
    return c.redirect("/", 302);
  } catch {
    return loginFailure(c);
  }
}

export function currentAccountController(c: Context<AppEnv>) {
  c.header("Cache-Control", "no-store");
  const { id, email, name, role, status, purpose, avatar_url } =
    c.get("authUser");
  return c.json({
    ok: true,
    user: { id, email, name, role, status, purpose, avatar_url },
  });
}

export async function updatePurposeController(
  c: Context<AppEnv>,
  purpose: string,
) {
  c.header("Cache-Control", "no-store");
  try {
    await updateAccountPurpose(c.get("db"), c.get("authUser"), purpose);
    return c.json({ ok: true, purpose });
  } catch (error) {
    if (error instanceof ProfileUpdateForbiddenError) {
      return c.json(
        { ok: false, error: "Akun ini tidak dapat mengubah profil." },
        403,
      );
    }
    return c.json({ ok: false, error: "Profil gagal disimpan." }, 500);
  }
}

export async function logoutController(c: Context<AppEnv>) {
  c.header("Cache-Control", "no-store");
  const token = getCookie(c, SESSION_COOKIE_NAME);
  try {
    await logout(c.get("db"), token);
  } catch {
    return c.json({ error: "Sesi gagal diakhiri." }, 500);
  }
  deleteCookie(c, SESSION_COOKIE_NAME, {
    path: "/",
    httpOnly: true,
    secure: true,
    sameSite: "Lax",
  });
  return c.json({ ok: true });
}

function loginFailure(c: Context<AppEnv>) {
  c.header("Cache-Control", "no-store");
  return c.redirect("/login?error=login_failed", 302);
}
