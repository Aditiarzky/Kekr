import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";

const mocks = vi.hoisted(() => ({
  createDatabase: vi.fn(),
}));

vi.mock("../db/index.js", () => ({
  createDatabase: mocks.createDatabase,
}));

import { Hono } from "hono";
import * as schema from "../db/schema.js";
import { categories, coverage, jobs, regions, users } from "../db/schema.js";
import type { Database } from "../db/index.js";
import { createSession, SESSION_COOKIE_NAME } from "../services/session.service.js";
import type { AppEnv } from "../types.js";
import { catalogRoutes } from "./catalog.routes.js";

function createTestApp() {
  const app = new Hono<AppEnv>();
  app.route("/api", catalogRoutes);
  app.onError((error, c) => {
    console.error("Catalog integration test error", error);
    return c.json({ ok: false, error: "Unexpected test error." }, 500);
  });
  return app;
}

function testEnvironment(databaseUrl = "libsql://catalog-test.turso.io") {
  return {
    TURSO_DATABASE_URL: databaseUrl,
    TURSO_AUTH_TOKEN: "catalog-integration-test-token",
  };
}

function sessionHeaders(token: string) {
  return { Cookie: `${SESSION_COOKIE_NAME}=${token}` };
}

describe("catalog API integration", () => {
  let client: ReturnType<typeof createClient>;
  let db: Database;
  let app: Hono<AppEnv>;
  let approvedToken: string;
  let adminToken: string;
  let nonApprovedTokens: string[];
  let now: number;

  beforeEach(async () => {
    vi.clearAllMocks();
    client = createClient({ url: "file::memory:" });
    db = drizzle(client, { schema });
    mocks.createDatabase.mockReturnValue(db);
    now = Math.floor(Date.now() / 1000);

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
      CREATE TABLE regions (
        code TEXT PRIMARY KEY,
        level INTEGER NOT NULL,
        parent_code TEXT,
        name TEXT NOT NULL,
        name_norm TEXT NOT NULL,
        kind TEXT
      );
      CREATE TABLE categories (
        id INTEGER PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        query_template TEXT NOT NULL,
        freshness_group TEXT NOT NULL DEFAULT 'default',
        is_active INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE coverage (
        id INTEGER PRIMARY KEY,
        category_id INTEGER NOT NULL,
        region_code TEXT NOT NULL,
        regency_code TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'queued',
        last_fetched_at INTEGER,
        result_count INTEGER,
        created_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
      CREATE TABLE jobs (
        id INTEGER PRIMARY KEY,
        type TEXT NOT NULL,
        coverage_id INTEGER,
        payload_json TEXT NOT NULL DEFAULT '{}',
        status TEXT NOT NULL DEFAULT 'queued',
        priority INTEGER NOT NULL DEFAULT 0,
        requested_by INTEGER,
        attempts INTEGER NOT NULL DEFAULT 0,
        max_attempts INTEGER NOT NULL DEFAULT 3,
        runner_id TEXT,
        lease_expires_at INTEGER,
        error TEXT,
        result_count INTEGER,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        started_at INTEGER,
        finished_at INTEGER
      );
      CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        description TEXT,
        updated_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
    `);

    const createUserSession = async (
      status: string,
      role: "user" | "admin",
      email: string,
    ) => {
      const user = await db.insert(users).values({
        email,
        googleSub: `${email}-sub`,
        name: email,
        role,
        status,
      }).returning({ id: users.id }).get();
      if (!user) throw new Error(`Gagal membuat fixture sesi untuk ${email}.`);
      return (await createSession(db, user.id)).token;
    };

    approvedToken = await createUserSession("approved", "user", "approved@example.test");
    adminToken = await createUserSession("approved", "admin", "admin@example.test");
    nonApprovedTokens = await Promise.all(
      ["pending", "rejected", "suspended"].map((status) =>
        createUserSession(status, "user", `${status}@example.test`),
      ),
    );

    await db.insert(regions).values([
      { code: "32", level: 1, parentCode: null, name: "Jawa Tengah", nameNorm: "jawa tengah" },
      { code: "3201", level: 2, parentCode: "32", name: "Jepara", nameNorm: "jepara", kind: "kabupaten" },
      { code: "3201010", level: 3, parentCode: "3201", name: "Mayong", nameNorm: "mayong" },
      { code: "3201020", level: 3, parentCode: "3201", name: "Batealit", nameNorm: "batealit" },
      { code: "3201030", level: 3, parentCode: "3201", name: "Mlonggo", nameNorm: "mlonggo" },
      { code: "3201040", level: 3, parentCode: "3201", name: "Keling", nameNorm: "keling" },
      { code: "3201050", level: 3, parentCode: "3201", name: "Tahunan", nameNorm: "tahunan" },
      { code: "3201060", level: 3, parentCode: "3201", name: "Pakis Aji", nameNorm: "pakis aji" },
    ]);
    await db.insert(categories).values([
      {
        id: 1,
        slug: "fast-category",
        name: "Kategori Cepat",
        queryTemplate: "internal:{region}",
        freshnessGroup: "fast",
        isActive: 1,
      },
      {
        id: 2,
        slug: "stable-category",
        name: "Kategori Stabil",
        queryTemplate: "internal:{region}",
        freshnessGroup: "stable",
        isActive: 1,
      },
      {
        id: 3,
        slug: "inactive-category",
        name: "Kategori Nonaktif",
        queryTemplate: "internal:{region}",
        freshnessGroup: "default",
        isActive: 0,
      },
      {
        id: 4,
        slug: "default-category",
        name: "Kategori Default",
        queryTemplate: "internal:{region}",
        freshnessGroup: "default",
        isActive: 1,
      },
    ]);
    await db.insert(coverage).values([
      {
        id: 1,
        categoryId: 1,
        regionCode: "3201010",
        regencyCode: "3201",
        status: "done",
        lastFetchedAt: now - 4 * 86_400,
        resultCount: 11,
      },
      {
        id: 2,
        categoryId: 1,
        regionCode: "3201020",
        regencyCode: "3201",
        status: "queued",
        lastFetchedAt: now - 50 * 86_400,
        resultCount: 3,
      },
      {
        id: 3,
        categoryId: 1,
        regionCode: "3201030",
        regencyCode: "3201",
        status: "done",
        lastFetchedAt: now - 50 * 86_400,
        resultCount: 5,
      },
      {
        id: 4,
        categoryId: 1,
        regionCode: "3201040",
        regencyCode: "3201",
        status: "failed",
        lastFetchedAt: now - 2 * 86_400,
        resultCount: 7,
      },
      {
        id: 5,
        categoryId: 1,
        regionCode: "3201050",
        regencyCode: "3201",
        status: "done",
        lastFetchedAt: now - 6 * 86_400,
        resultCount: 9,
      },
      {
        id: 6,
        categoryId: 2,
        regionCode: "3201010",
        regencyCode: "3201",
        status: "done",
        lastFetchedAt: now - 90 * 86_400,
        resultCount: 20,
      },
      {
        id: 7,
        categoryId: 4,
        regionCode: "3201010",
        regencyCode: "3201",
        status: "done",
        lastFetchedAt: now - 29 * 86_400,
        resultCount: 1,
      },
    ]);
    await db.insert(jobs).values([
      { id: 1, type: "scrape", coverageId: 2, status: "queued" },
      { id: 2, type: "scrape", coverageId: 3, status: "running" },
    ]);
    await db.insert(schema.settings).values([
      { key: "stale_days.fast", value: "5" },
      { key: "stale_days.stable", value: "100" },
    ]);
    app = createTestApp();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await client.close();
  });

  it("requires an approved account and permits an approved admin", async () => {
    const endpoints = [
      "/api/regions",
      "/api/categories",
      "/api/coverage?category_id=1&region_code=3201",
    ];

    for (const endpoint of endpoints) {
      const anonymous = await app.request(endpoint, {}, testEnvironment());
      expect(anonymous.status).toBe(401);
      expect(await anonymous.json()).toMatchObject({
        ok: false,
        error: "Sesi diperlukan.",
      });

      for (const token of nonApprovedTokens) {
        const response = await app.request(
          endpoint,
          { headers: sessionHeaders(token) },
          testEnvironment(),
        );
        expect(response.status).toBe(403);
        expect(await response.json()).toMatchObject({ ok: false });
      }

      for (const token of [approvedToken, adminToken]) {
        const response = await app.request(
          endpoint,
          { headers: sessionHeaders(token) },
          testEnvironment(),
        );
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ ok: true });
      }
    }
  });

  it("returns the region hierarchy with stable fields and order", async () => {
    const provinces = await app.request(
      "/api/regions",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    const regencies = await app.request(
      "/api/regions?parent=32",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    const districts = await app.request(
      "/api/regions?parent=3201",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    const districtBody = await districts.json() as {
      ok: boolean;
      data: Array<{ code: string; level: number }>;
    };

    expect(await provinces.json()).toEqual({
      ok: true,
      data: [{
        code: "32",
        name: "Jawa Tengah",
        level: 1,
        parent_code: null,
        kind: null,
      }],
    });
    expect(await regencies.json()).toMatchObject({
      ok: true,
      data: [{
        code: "3201",
        name: "Jepara",
        level: 2,
        parent_code: "32",
        kind: "kabupaten",
      }],
    });
    expect(districtBody.ok).toBe(true);
    expect(districtBody.data).toHaveLength(6);
    expect(districtBody.data.every((region) => region.level === 3)).toBe(true);
  });

  it("returns active categories without exposing internal query templates", async () => {
    const response = await app.request(
      "/api/categories",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    const body = await response.json() as {
      ok: boolean;
      data: Array<Record<string, unknown>>;
    };

    expect(body.ok).toBe(true);
    expect(body.data).toEqual([
      {
        id: 1,
        slug: "fast-category",
        name: "Kategori Cepat",
        freshness_group: "fast",
      },
      {
        id: 4,
        slug: "default-category",
        name: "Kategori Default",
        freshness_group: "default",
      },
      {
        id: 2,
        slug: "stable-category",
        name: "Kategori Stabil",
        freshness_group: "stable",
      },
    ]);
    expect(body.data.every((category) => !("query_template" in category))).toBe(true);
  });

  it("rejects prohibited category names before moderation or database writes", async () => {
    for (const name of ["anjing", "anj*ng", "anj1ng", "asu", "bangsat"]) {
      const response = await app.request(
        "/api/categories",
        {
          method: "POST",
          headers: {
            ...sessionHeaders(approvedToken),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ name }),
        },
        { ...testEnvironment(), OPENAI_API_KEY: "test-key" },
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        ok: false,
        error: "Nama kategori mengandung kata yang tidak pantas.",
      });
    }
  });

  it("searches active categories by slug or name prefix", async () => {
    const bySlug = await app.request(
      "/api/categories?q=stable",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    expect(await bySlug.json()).toEqual({
      ok: true,
      data: [{
        id: 2,
        slug: "stable-category",
        name: "Kategori Stabil",
        freshness_group: "stable",
      }],
    });

    const byNameCaseInsensitive = await app.request(
      "/api/categories?q=kategori%20cepat",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    expect(await byNameCaseInsensitive.json()).toEqual({
      ok: true,
      data: [{
        id: 1,
        slug: "fast-category",
        name: "Kategori Cepat",
        freshness_group: "fast",
      }],
    });

    const noMatch = await app.request(
      "/api/categories?q=tidak-ada",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    expect(await noMatch.json()).toEqual({ ok: true, data: [] });

    const empty = await app.request(
      "/api/categories?q=",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    expect(empty.status).toBe(400);
    const invalid = await app.request(
      "/api/categories?extra=1",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    expect(invalid.status).toBe(400);
  });

  it("searches regions by level and name prefix instead of scanning every region", async () => {
    const provinces = await app.request(
      "/api/regions?q=jawa&level=1",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    const regencies = await app.request(
      "/api/regions?q=jep&level=2&parent=32",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    const districts = await app.request(
      "/api/regions?q=may&level=3&parent=3201",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    const globalSearch = await app.request(
      "/api/regions?q=mayong&level=3",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );

    expect(await provinces.json()).toEqual({
      ok: true,
      data: [{
        code: "32",
        name: "Jawa Tengah",
        level: 1,
        parent_code: null,
        kind: null,
      }],
    });
    expect(await regencies.json()).toEqual({
      ok: true,
      data: [{
        code: "3201",
        name: "Jepara",
        level: 2,
        parent_code: "32",
        kind: "kabupaten",
      }],
    });
    expect(await districts.json()).toEqual({
      ok: true,
      data: [{
        code: "3201010",
        name: "Mayong",
        level: 3,
        parent_code: "3201",
        kind: null,
      }],
    });
    expect(await globalSearch.json()).toEqual({
      ok: true,
      data: [{
        code: "3201010",
        name: "Mayong",
        level: 3,
        parent_code: "3201",
        kind: null,
      }],
    });
  });

  it("returns ok-false for search query combinations that are invalid", async () => {
    const responses = await Promise.all([
      app.request(
        "/api/regions?q=jep",
        { headers: sessionHeaders(approvedToken) },
        testEnvironment(),
      ),
      app.request(
        "/api/regions?q=jep&level=4",
        { headers: sessionHeaders(approvedToken) },
        testEnvironment(),
      ),
      app.request(
        "/api/regions?level=4",
        { headers: sessionHeaders(approvedToken) },
        testEnvironment(),
      ),
      app.request(
        "/api/categories?extra=1",
        { headers: sessionHeaders(approvedToken) },
        testEnvironment(),
      ),
    ]);

    expect(responses.map((response) => response.status)).toEqual([400, 400, 400, 400]);
    for (const response of responses) {
      expect(await response.json()).toMatchObject({ ok: false, error: expect.any(String) });
    }
  });

  it("derives coverage states and freshness without creating records", async () => {
    const coverageBefore = await db.select().from(coverage).all();
    const jobsBefore = await db.select().from(jobs).all();
    const response = await app.request(
      "/api/coverage?category_id=1&region_code=3201",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    const body = await response.json() as {
      ok: boolean;
      data: {
        region_level: number;
        items: Array<{
          region_code: string;
          status: string;
          last_fetched_at: number | null;
          result_count: number | null;
        }>;
      };
    };
    const items = new Map(body.data.items.map((item) => [item.region_code, item]));

    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.data.region_level).toBe(2);
    expect(items.get("3201010")).toMatchObject({ status: "fresh", result_count: 11 });
    expect(items.get("3201020")).toMatchObject({ status: "queued", result_count: 3 });
    expect(items.get("3201030")).toMatchObject({ status: "running", result_count: 5 });
    expect(items.get("3201040")).toMatchObject({ status: "failed", result_count: 7 });
    expect(items.get("3201050")).toMatchObject({ status: "stale", result_count: 9 });
    expect(items.get("3201060")).toMatchObject({
      status: "none",
      last_fetched_at: null,
      result_count: null,
    });
    expect(await db.select().from(coverage).all()).toEqual(coverageBefore);
    expect(await db.select().from(jobs).all()).toEqual(jobsBefore);

    const districtCoverage = await app.request(
      "/api/coverage?category_id=2&region_code=3201010",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    expect(await districtCoverage.json()).toMatchObject({
      ok: true,
      data: {
        region_level: 3,
        items: [{
          region_code: "3201010",
          status: "fresh",
          result_count: 20,
        }],
      },
    });

    const defaultFreshness = await app.request(
      "/api/coverage?category_id=4&region_code=3201010",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    expect(await defaultFreshness.json()).toMatchObject({
      ok: true,
      data: {
        items: [{
          region_code: "3201010",
          status: "fresh",
          result_count: 1,
        }],
      },
    });
  });

  it("returns consistent ok-false responses for invalid inputs and resource errors", async () => {
    const requests = [
      app.request("/api/regions?parent=", { headers: sessionHeaders(approvedToken) }, testEnvironment()),
      app.request("/api/regions?parent=unknown", { headers: sessionHeaders(approvedToken) }, testEnvironment()),
      app.request("/api/regions?parent=3201010", { headers: sessionHeaders(approvedToken) }, testEnvironment()),
      app.request("/api/coverage?category_id=nope&region_code=3201010", { headers: sessionHeaders(approvedToken) }, testEnvironment()),
      app.request("/api/coverage?category_id=3&region_code=3201010", { headers: sessionHeaders(approvedToken) }, testEnvironment()),
      app.request("/api/coverage?category_id=1&region_code=32", { headers: sessionHeaders(approvedToken) }, testEnvironment()),
      app.request("/api/coverage?category_id=1&region_code=unknown", { headers: sessionHeaders(approvedToken) }, testEnvironment()),
      app.request("/api/coverage?category_id=1&region_code=3201010&extra=1", { headers: sessionHeaders(approvedToken) }, testEnvironment()),
    ];
    const responses = await Promise.all(requests);

    expect(responses.map((response) => response.status)).toEqual([
      400, 404, 400, 400, 404, 400, 404, 400,
    ]);
    for (const response of responses) {
      expect(await response.json()).toMatchObject({ ok: false, error: expect.any(String) });
    }
  });

  it("returns ok-false for database configuration and unexpected failures", async () => {
    const missingDatabase = await app.request("/api/categories", {}, {});
    expect(missingDatabase.status).toBe(503);
    expect(await missingDatabase.json()).toMatchObject({ ok: false });

    const unsupportedDatabase = await app.request(
      "/api/categories",
      {},
      testEnvironment("ftp://catalog-test.turso.io"),
    );
    expect(unsupportedDatabase.status).toBe(503);
    expect(await unsupportedDatabase.json()).toMatchObject({ ok: false });

    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.createDatabase.mockImplementationOnce(() => {
      throw new Error("database factory failure");
    });
    const unexpected = await app.request(
      "/api/categories",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    expect(unexpected.status).toBe(500);
    expect(await unexpected.json()).toEqual({
      ok: false,
      error: "Terjadi kesalahan internal.",
    });
    await client.execute(
      "UPDATE settings SET value = 'invalid' WHERE key = 'stale_days.fast'",
    );
    const invalidSetting = await app.request(
      "/api/coverage?category_id=1&region_code=3201",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    expect(invalidSetting.status).toBe(500);
    expect(await invalidSetting.json()).toEqual({
      ok: false,
      error: "Terjadi kesalahan internal.",
    });
    expect(errorSpy).toHaveBeenCalledTimes(2);
  });
});
