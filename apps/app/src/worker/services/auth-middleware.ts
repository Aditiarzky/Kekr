import { deleteCookie, getCookie } from "hono/cookie";
import type { MiddlewareHandler } from "hono";
import { findActiveSession, SESSION_COOKIE_NAME } from "./session.service.js";
import type { AppEnv } from "../types.js";

export const requireSession: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE_NAME);
  if (!token) return c.json({ ok: false, error: "Sesi diperlukan." }, 401);

  const session = await findActiveSession(c.get("db"), token);
  if (!session) {
    deleteCookie(c, SESSION_COOKIE_NAME, {
      path: "/",
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
    });
    return c.json(
      { ok: false, error: "Sesi tidak valid atau sudah kedaluwarsa." },
      401,
    );
  }

  c.set("authUser", {
    id: session.userId,
    email: session.email,
    name: session.name,
    role: session.role,
    status: session.status,
    purpose: session.purpose,
    avatar_url: session.avatar_url,
  });
  await next();
};

export const requireApprovedAccount: MiddlewareHandler<AppEnv> = async (
  c,
  next,
) => {
  if (c.get("authUser").status !== "approved") {
    return c.json(
      { ok: false, error: "Akun belum disetujui untuk mengakses fitur ini." },
      403,
    );
  }
  await next();
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.get("authUser").role !== "admin") {
    return c.json({ ok: false, error: "Akses terbatas untuk admin." }, 403);
  }
  await next();
};
