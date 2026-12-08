import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { eq } from "drizzle-orm";

const mocks = vi.hoisted(() => ({
  createDatabase: vi.fn(),
}));

vi.mock("../db/index.js", () => ({
  createDatabase: mocks.createDatabase,
}));

import { Hono } from "hono";
import * as schema from "../db/schema.js";
import { users, runners } from "../db/schema.js";
import type { Database } from "../db/index.js";
import { SESSION_COOKIE_NAME, createSession } from "../services/session.service.js";
import type { AppEnv } from "../types.js";
import { adminRoutes } from "./admin.routes.js";
import { runnerStatusRoutes } from "./runner-status.routes.js";

function createTestApp() {
  const app = new Hono<AppEnv>();
  app.route("/api/admin", adminRoutes);
  app.route("/api/runner-status", runnerStatusRoutes);
  return app;
}

function testEnvironment() {
  return {
    TURSO_DATABASE_URL: "libsql://integration-test.turso.io",
    TURSO_AUTH_TOKEN: "integration-test-token",
  };
}

function sessionHeaders(token: string) {
  return { Cookie: `${SESSION_COOKIE_NAME}=${token}` };
}

function mutationHeaders(token: string) {
  return {
    ...sessionHeaders(token),
    Origin: "http://localhost",
    "Content-Type": "application/json",
  };
}

describe("admin and settings integration", () => {
  let client: ReturnType<typeof createClient>;
  let db: Database;
  let app: Hono<AppEnv>;
  let adminToken: string;
  let userToken: string;
  let userId: number;

  beforeEach(async () => {
    vi.clearAllMocks();
    client = createClient({ url: "file::memory:" });
    db = drizzle(client, { schema });
    mocks.createDatabase.mockReturnValue(db);

    await client.executeMultiple(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE,
        google_sub TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        avatar_url TEXT,
        purpose TEXT,
        role TEXT NOT NULL DEFAULT 'user',
        status TEXT NOT NULL DEFAULT 'pending',
        quota_requests_monthly INTEGER,
        quota_export_monthly INTEGER,
        reviewed_by INTEGER,
        reviewed_at INTEGER,
        review_note TEXT,
        updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
        created_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
      CREATE TABLE sessions (
        id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
      CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        description TEXT,
        updated_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
      CREATE TABLE runners (
        id TEXT PRIMARY KEY,
        token_hash TEXT NOT NULL,
        version TEXT,
        last_seen_at INTEGER,
        created_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
    `);

    const admin = await db
      .insert(users)
      .values({
        email: "admin@example.test",
        googleSub: "admin-sub",
        name: "Test Admin",
        role: "admin",
        status: "approved",
      })
      .returning({ id: users.id })
      .get();
    const user = await db
      .insert(users)
      .values({
        email: "user@example.test",
        googleSub: "user-sub",
        name: "Test User",
        role: "user",
        status: "pending",
      })
      .returning({ id: users.id })
      .get();

    adminToken = (await createSession(db, admin.id)).token;
    userToken = (await createSession(db, user.id)).token;
    userId = user.id;
    app = createTestApp();
  });

  afterEach(async () => {
    await client.close();
  });

  it("requires a session and admin role before returning admin settings", async () => {
    const anonymous = await app.request(
      "/api/admin/settings",
      {},
      testEnvironment(),
    );
    const regularUser = await app.request(
      "/api/admin/settings",
      { headers: sessionHeaders(userToken) },
      testEnvironment(),
    );
    const admin = await app.request(
      "/api/admin/settings",
      { headers: sessionHeaders(adminToken) },
      testEnvironment(),
    );

    expect(anonymous.status).toBe(401);
    expect(regularUser.status).toBe(403);
    expect(admin.status).toBe(200);
    expect(await admin.json()).toMatchObject({
      ok: true,
      data: expect.arrayContaining([
        expect.objectContaining({
          key: "quota.data_request.monthly",
          value: 10,
        }),
      ]),
    });
  });

  it("rejects invalid review and settings payloads without changing records", async () => {
    const invalidReview = await app.request(
      `/api/admin/users/${userId}/review`,
      {
        method: "PATCH",
        headers: mutationHeaders(adminToken),
        body: JSON.stringify({ decision: "unknown", note: null }),
      },
      testEnvironment(),
    );
    const invalidSettings = await app.request(
      "/api/admin/settings",
      {
        method: "PUT",
        headers: mutationHeaders(adminToken),
        body: JSON.stringify({ "quota.data_request.monthly": 10001 }),
      },
      testEnvironment(),
    );

    expect(invalidReview.status).toBe(400);
    expect(invalidSettings.status).toBe(400);
    expect(
      await db
        .select({ status: users.status })
        .from(users)
        .where(eq(users.id, userId))
        .get(),
    ).toEqual({ status: "pending" });
    expect(
      await db.select().from(schema.settings).all(),
    ).toHaveLength(0);
  });

  it("prevents a non-admin from changing user status", async () => {
    const response = await app.request(
      `/api/admin/users/${userId}/review`,
      {
        method: "PATCH",
        headers: mutationHeaders(userToken),
        body: JSON.stringify({ decision: "approved", note: "not allowed" }),
      },
      testEnvironment(),
    );

    expect(response.status).toBe(403);
    expect(
      await db
        .select({ status: users.status })
        .from(users)
        .where(eq(users.id, userId))
        .get(),
    ).toEqual({ status: "pending" });
  });

  it("persists a review decision and applies changed settings to subsequent reads", async () => {
    const now = Math.floor(Date.now() / 1000);
    await db.insert(runners).values({
      id: "runner-test",
      tokenHash: "unused-test-hash",
      version: "1.0.0",
      lastSeenAt: now - 80,
    });

    const baselineStatus = await app.request(
      "/api/runner-status",
      { headers: sessionHeaders(adminToken) },
      testEnvironment(),
    );
    expect(await baselineStatus.json()).toMatchObject({
      runners: [{ status: "online" }],
    });

    const review = await app.request(
      `/api/admin/users/${userId}/review`,
      {
        method: "PATCH",
        headers: mutationHeaders(adminToken),
        body: JSON.stringify({ decision: "approved", note: "Sudah diverifikasi" }),
      },
      testEnvironment(),
    );
    expect(review.status).toBe(200);
    expect(await review.json()).toMatchObject({
      ok: true,
      data: [{ id: userId, status: "approved", reviewed_by: 1 }],
    });

    const updateSettings = await app.request(
      "/api/admin/settings",
      {
        method: "PUT",
        headers: mutationHeaders(adminToken),
        body: JSON.stringify({
          "runner.offline_after_seconds": 60,
          "quota.data_request.monthly": 42,
        }),
      },
      testEnvironment(),
    );
    expect(updateSettings.status).toBe(200);

    const updatedStatus = await app.request(
      "/api/runner-status",
      { headers: sessionHeaders(adminToken) },
      testEnvironment(),
    );
    const updatedSettings = await app.request(
      "/api/admin/settings",
      { headers: sessionHeaders(adminToken) },
      testEnvironment(),
    );

    expect(await updatedStatus.json()).toMatchObject({
      runners: [{ status: "offline" }],
    });
    expect(await updatedSettings.json()).toMatchObject({
      ok: true,
      data: expect.arrayContaining([
        expect.objectContaining({
          key: "quota.data_request.monthly",
          value: 42,
        }),
      ]),
    });
    expect(
      await db
        .select({
          status: users.status,
          reviewedBy: users.reviewedBy,
          reviewNote: users.reviewNote,
        })
        .from(users)
        .where(eq(users.id, userId))
        .get(),
    ).toMatchObject({
      status: "approved",
      reviewedBy: 1,
      reviewNote: "Sudah diverifikasi",
    });
  });
});
