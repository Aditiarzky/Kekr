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
import { and, eq } from "drizzle-orm";
import { categories, coverage, jobs, jobWatchers, regions, settings, usageLog, users } from "../db/schema.js";
import type { Database } from "../db/index.js";
import { createSession, SESSION_COOKIE_NAME } from "../services/session.service.js";
import type { AppEnv } from "../types.js";
import { requestRoutes } from "./request.routes.js";

function createTestApp() {
  const app = new Hono<AppEnv>();
  app.route("/api/requests", requestRoutes);
  app.onError((error, c) => {
    console.error("Request integration test error", error);
    return c.json({ ok: false, error: "Unexpected test error." }, 500);
  });
  return app;
}

function testEnvironment(databaseUrl = "libsql://request-test.turso.io") {
  return {
    TURSO_DATABASE_URL: databaseUrl,
    TURSO_AUTH_TOKEN: "request-integration-test-token",
  };
}

function sessionHeaders(token: string) {
  return { Cookie: `${SESSION_COOKIE_NAME}=${token}` };
}

describe("request API integration", () => {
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
        const memoryDb = drizzle(client, { schema });
        // libsql reconnects to an empty database when file::memory: opens a transaction.
        db = new Proxy(memoryDb, {
          get(target, property, receiver) {
            if (property === "transaction") {
              return <T>(callback: (tx: typeof memoryDb) => Promise<T>) => callback(target);
            }
            return Reflect.get(target, property, receiver);
          },
        });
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
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        UNIQUE (category_id, region_code)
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
      CREATE UNIQUE INDEX uq_jobs_scrape_active
        ON jobs (coverage_id)
        WHERE type = 'scrape' AND status IN ('queued', 'running');
      CREATE TABLE job_watchers (
        job_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        PRIMARY KEY (job_id, user_id)
      );
      CREATE TABLE usage_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        kind TEXT NOT NULL,
        amount INTEGER NOT NULL DEFAULT 1,
        period TEXT NOT NULL,
        ref_job_id INTEGER,
        created_at INTEGER NOT NULL DEFAULT (unixepoch())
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
    ]);
    await db.insert(settings).values([
      { key: "quota.data_request.monthly", value: "10" },
      { key: "quota.data_request.concurrent", value: "2" },
      { key: "quota.global.jobs_daily", value: "50" },
    ]);
    app = createTestApp();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await client.close();
  });

  const postRequest = async (token: string, body: Record<string, unknown>) =>
    app.request(
      "/api/requests",
      { method: "POST", headers: { ...sessionHeaders(token), "content-type": "application/json" }, body: JSON.stringify(body) },
      testEnvironment(),
    );

  it("rejects requests from unauthenticated or non-approved accounts", async () => {
    const anon = await app.request(
      "/api/requests",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ category_id: 1, region_code: "3201010" }),
      },
      testEnvironment(),
    );
    expect(anon.status).toBe(401);
    expect(await anon.json()).toMatchObject({ ok: false });

    for (const token of nonApprovedTokens) {
      const response = await postRequest(token, { category_id: 1, region_code: "3201010" });
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ ok: false });
    }
  });

  it("returns 400 when neither region_code nor regency_code is provided", async () => {
    const response = await postRequest(approvedToken, { category_id: 1 });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: "region_code atau regency_code wajib diberikan.",
    });
  });

  it("returns 404 for unknown or inactive category", async () => {
    const unknown = await postRequest(approvedToken, { category_id: 999, region_code: "3201010" });
    expect(unknown.status).toBe(404);

    const inactive = await postRequest(approvedToken, {
      category_id: 99,
      region_code: "3201010",
    });
    expect(inactive.status).toBe(404);
  });

  it("returns 400 when region_code is not level 3", async () => {
    const response = await postRequest(approvedToken, { category_id: 1, region_code: "3201" });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: "region_code harus level 3 (kecamatan).",
    });
  });

  it("returns 404 for unknown region code", async () => {
    const response = await postRequest(approvedToken, { category_id: 1, region_code: "9999999" });
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ ok: false, error: "Wilayah tidak ditemukan." });
  });

  it("creates a new job, coverage, usage log, and watcher", async () => {
    const response = await postRequest(approvedToken, {
      category_id: 1,
      region_code: "3201010",
    });
    expect(response.status).toBe(200);
    const body = await response.json() as {
      ok: boolean;
      data: {
        job: { id: number; type: string; status: string };
        coverage: { category_id: number; region_code: string; region_level: number };
        usage_log: Record<string, unknown>;
        watchers: Array<{ user_id: number }>;
      };
    };
    expect(body.ok).toBe(true);
    expect(body.data.job).toMatchObject({ type: "scrape", status: "queued" });
    expect(body.data.coverage).toEqual({
      category_id: 1,
      region_code: "3201010",
      region_level: 3,
    });
    expect(body.data.usage_log).toMatchObject({ kind: "data_request", amount: 1, ref_job_id: body.data.job.id });
    expect(body.data.watchers).toEqual([{ user_id: expect.any(Number) }]);

    // coverage dibuat
    const cov = await db.select().from(coverage)
      .where(and(eq(coverage.categoryId, 1), eq(coverage.regionCode, "3201010")))
      .get();
    expect(cov).not.toBeNull();
    expect(cov?.status).toBe("queued");

    // job dibuat dengan coverage yang benar, bukan id category
    const job = await db.select().from(jobs).get();
    expect(job?.coverageId).toBe(cov?.id);
    expect(job?.requestedBy).toBeGreaterThan(0);
    expect(JSON.parse(job?.payloadJson ?? "{}")).toEqual({
      query: "internal:Mayong",
      lang: "id",
      depth: 1,
    });

    // usage log 1 baris, job match
    const logs = await db.select().from(usageLog).all();
    expect(logs).toHaveLength(1);
    expect(logs[0]?.refJobId).toBe(job?.id);
    expect(logs[0]?.period).toMatch(/^\d{4}-\d{2}$/);

    // watcher terhubung ke job (bukan id watchers lain)
    const watchers = await db.select().from(jobWatchers).all();
    expect(watchers).toHaveLength(1);
    expect(watchers[0]?.jobId).toBe(job?.id);
    expect(watchers[0]?.userId).toBeGreaterThan(0);
  });

  it("returns 429 with stable code when monthly quota is exhausted", async () => {
    await db.update(settings).set({ value: "1" })
      .where(eq(settings.key, "quota.data_request.monthly")).run();
    const first = await postRequest(approvedToken, {
      category_id: 1,
      region_code: "3201010",
    });
    expect(first.status).toBe(200);

    const response = await postRequest(approvedToken, {
      category_id: 1,
      region_code: "3201020",
    });
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({
      ok: false,
      code: "monthly_quota",
    });
  });

  it("returns 429 when concurrent quota is reached (no new job / watcher)", async () => {
    // Job aktif 1 milik user lain, jadi concurrent = 1/2
    const otherUser = await db.insert(users).values({
      email: "other@example.test",
      googleSub: "other@example.test-sub",
      name: "other@example.test",
      role: "user",
      status: "approved",
    }).returning({ id: users.id }).get();
    if (!otherUser) throw new Error("Gagal membuat fixture user lain.");
    await db.insert(jobs).values({
      type: "scrape",
      coverageId: null,
      status: "running",
      requestedBy: otherUser.id,
    });

    const response = await postRequest(approvedToken, {
      category_id: 1,
      region_code: "3201010",
    });
    expect(response.status).toBe(200);

    // Job aktif kedua, total 2
    const r2 = await postRequest(approvedToken, {
      category_id: 1,
      region_code: "3201020",
    });
    expect(r2.status).toBe(200);

    // Ketiga -> concurrent tercapai
    const r3 = await postRequest(approvedToken, {
      category_id: 1,
      region_code: "3201030",
    });
    expect(r3.status).toBe(429);
    expect(await r3.json()).toMatchObject({
      ok: false,
      code: "concurrent_quota",
    });
  });

  it("returns 429 when global daily job limit is reached", async () => {
    // Setting limit ke 1, lalu buat 1 job, berikutnya 429
    await db.update(settings).set({ value: "1" })
      .where(eq(settings.key, "quota.global.jobs_daily")).run();

    const r1 = await postRequest(approvedToken, { category_id: 1, region_code: "3201010" });
    expect(r1.status).toBe(200);

    const r2 = await postRequest(approvedToken, { category_id: 1, region_code: "3201020" });
    expect(r2.status).toBe(429);
    expect(await r2.json()).toMatchObject({
      ok: false,
      code: "global_daily_limit",
    });
  });

  it("allows admins past monthly, concurrent, and global job quotas without changing limits", async () => {
    await db.update(settings).set({ value: "0" })
      .where(eq(settings.key, "quota.data_request.monthly")).run();
    await db.update(settings).set({ value: "0" })
      .where(eq(settings.key, "quota.data_request.concurrent")).run();
    await db.update(settings).set({ value: "0" })
      .where(eq(settings.key, "quota.global.jobs_daily")).run();

    const adminResponse = await postRequest(adminToken, {
      category_id: 1,
      region_code: "3201010",
    });
    expect(adminResponse.status).toBe(200);
    expect(await adminResponse.json()).toMatchObject({ ok: true });

    const regularResponse = await postRequest(approvedToken, {
      category_id: 1,
      region_code: "3201020",
    });
    expect(regularResponse.status).toBe(429);
    expect(await regularResponse.json()).toMatchObject({
      ok: false,
      code: "monthly_quota",
    });

    const limits = await db.select().from(settings).all();
    expect(limits.find((setting) => setting.key === "quota.data_request.monthly")?.value).toBe("0");
    expect(limits.find((setting) => setting.key === "quota.data_request.concurrent")?.value).toBe("0");
    expect(limits.find((setting) => setting.key === "quota.global.jobs_daily")?.value).toBe("0");
  });

  it("follows an active job by adding watcher only once and does not charge", async () => {
    // Buat job aktif manual milik user lain
    const cov = await db.insert(coverage).values({
      categoryId: 1,
      regionCode: "3201010",
      regencyCode: "3201",
      status: "queued",
    }).returning({ id: coverage.id }).get();
    if (!cov) throw new Error("Gagal fixture coverage.");

    const jobRes = await db.insert(jobs).values({
      type: "scrape",
      coverageId: cov.id,
      status: "running",
      requestedBy: 999,
      payloadJson: "{}",
    }).returning({ id: jobs.id }).get();
    if (!jobRes) throw new Error("Gagal fixture job.");

    const r1 = await postRequest(approvedToken, {
      category_id: 1,
      region_code: "3201010",
    });
    expect(r1.status).toBe(200);
    const body1 = await r1.json() as {
      data: { job: { id: number }; usage_log: unknown };
    };
    expect(body1.data.job.id).toBe(jobRes.id);
    expect(body1.data.usage_log).toBeNull();

    // Request kedua: watcher ditambah, tidak membuat job baru
    const r2 = await postRequest(approvedToken, {
      category_id: 1,
      region_code: "3201010",
    });
    expect(r2.status).toBe(200);
    const body2 = await r2.json() as { data: { job: { id: number }; usage_log: unknown } };
    expect(body2.data.job.id).toBe(jobRes.id);
    expect(body2.data.usage_log).toBeNull();

    // Hanya 1 job baru (fixture), 2 watcher
    const jobsCount = await db.select().from(jobs).all();
    expect(jobsCount).toHaveLength(1);
    const watchers = await db.select().from(jobWatchers).all();
    expect(watchers).toHaveLength(1);
    expect(watchers[0]?.jobId).toBe(jobRes.id);

    // Tidak ada usage log baru
    const logs = await db.select().from(usageLog).all();
    expect(logs).toHaveLength(0);
  });

  it("creates a new job when coverage is stale (last fetch too old)", async () => {
    // Coverage ada, status done, tapi lastFetchedAt sangat lama
    await db.insert(coverage).values({
      categoryId: 1,
      regionCode: "3201010",
      regencyCode: "3201",
      status: "done",
      lastFetchedAt: now - 100 * 86_400,
      resultCount: 1,
    }).run();

    const response = await postRequest(approvedToken, {
      category_id: 1,
      region_code: "3201010",
    });
    expect(response.status).toBe(200);
    const body = await response.json() as { data: { job: { id: number }; usage_log: unknown } };
    expect(body.data.job).toMatchObject({ type: "scrape", status: "queued" });
    expect(body.data.usage_log).toMatchObject({ kind: "data_request" });
  });

  it("creates a new job after failed coverage", async () => {
    await db.insert(coverage).values({
      categoryId: 1,
      regionCode: "3201010",
      regencyCode: "3201",
      status: "failed",
      lastFetchedAt: now - 10 * 86_400,
      resultCount: 3,
    }).run();

    const response = await postRequest(approvedToken, {
      category_id: 1,
      region_code: "3201010",
    });
    expect(response.status).toBe(200);
    const body = await response.json() as { data: { job: { id: number } } };
    expect(body.data.job).toMatchObject({ type: "scrape", status: "queued" });
  });

  it("returns fresh coverage without creating a job or consuming quota", async () => {
    // Coverage fresh (done 1 jam lalu)
    await db.insert(coverage).values({
      categoryId: 1,
      regionCode: "3201010",
      regencyCode: "3201",
      status: "done",
      lastFetchedAt: now - 3600,
      resultCount: 5,
    }).run();

    const response = await postRequest(approvedToken, {
      category_id: 1,
      region_code: "3201010",
    });
    expect(response.status).toBe(200);
    const body = await response.json() as {
      data: { status: string; job: unknown; usage_log: unknown };
    };
    expect(body.data.status).toBe("fresh");
    expect(body.data.job).toBeNull();
    expect(body.data.usage_log).toBeNull();
  });

  it("accepts regency_code level 2 and expands to first child district", async () => {
    await db.update(settings).set({ value: "10" })
      .where(eq(settings.key, "quota.data_request.concurrent")).run();
    const response = await postRequest(approvedToken, {
      category_id: 1,
      regency_code: "3201",
    });
    expect(response.status).toBe(200);
    const body = await response.json() as {
      data: {
        requests: Array<{ region_code: string }>;
        coverage: { region_code?: string; region_level: number };
      };
    };
    expect(body.data.requests).toHaveLength(3);
    expect(body.data.requests.map((item: { region_code: string }) => item.region_code))
      .toEqual(["3201010", "3201020", "3201030"]);
  });

  it("lists only the user's requested jobs with quota and status summary", async () => {
    const user = await db.select({ id: users.id })
      .from(users)
      .where(eq(users.email, "approved@example.test"))
      .get();
    if (!user) throw new Error("Akun fixture tidak ditemukan.");

    const coverageRows = await db.insert(coverage).values([
      { categoryId: 1, regionCode: "3201010", regencyCode: "3201", status: "done", resultCount: 3 },
      { categoryId: 1, regionCode: "3201020", regencyCode: "3201", status: "failed", resultCount: 0 },
      { categoryId: 2, regionCode: "3201030", regencyCode: "3201", status: "running", resultCount: null },
    ]).returning({ id: coverage.id }).all();
    const otherUser = await db.insert(users).values({
      email: "request-owner-other@example.test",
      googleSub: "request-owner-other-sub",
      name: "Other Request Owner",
      status: "approved",
    }).returning({ id: users.id }).get();
    if (!otherUser) throw new Error("User fixture lain gagal dibuat.");

    await db.insert(jobs).values([
      { type: "scrape", coverageId: coverageRows[0]!.id, status: "done", requestedBy: user.id, createdAt: now - 30, resultCount: 3 },
      { type: "scrape", coverageId: coverageRows[1]!.id, status: "failed", requestedBy: user.id, createdAt: now - 20, error: "runner gagal" },
      { type: "scrape", coverageId: coverageRows[2]!.id, status: "running", requestedBy: user.id, createdAt: now - 10 },
      { type: "scrape", coverageId: coverageRows[0]!.id, status: "queued", requestedBy: otherUser.id, createdAt: now },
    ]);
    await db.insert(usageLog).values({
      userId: user.id,
      kind: "data_request",
      amount: 2,
      period: new Date(now * 1000).toISOString().slice(0, 7),
      refJobId: null,
    });

    const response = await app.request(
      "/api/requests?limit=10",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    expect(response.status).toBe(200);
    const body = await response.json() as {
      ok: boolean;
      data: {
        items: Array<{ id: number; status: string }>;
        summary: {
          quota: { limit: number | null; used: number; remaining: number | null; unlimited: boolean };
          counts: { total: number; queued: number; running: number; done: number; failed: number };
          categories: Array<{ id: number; slug: string; name: string; count: number }>;
        };
      };
    };
    expect(body.data.items).toHaveLength(3);
    expect(body.data.items.map((item) => item.status)).toEqual(["running", "failed", "done"]);
    expect(body.data.summary.quota).toMatchObject({ limit: 10, used: 2, remaining: 8, unlimited: false });
    expect(body.data.summary.counts).toEqual({ total: 3, queued: 0, running: 1, done: 1, failed: 1 });
    expect(body.data.summary.categories).toEqual([
      { id: 1, slug: "fast-category", name: "Kategori Cepat", count: 2 },
      { id: 2, slug: "stable-category", name: "Kategori Stabil", count: 1 },
    ]);
  });

  it("filters request list by status, regency, and category", async () => {
    const user = await db.select({ id: users.id }).from(users)
      .where(eq(users.email, "approved@example.test")).get();
    if (!user) throw new Error("Akun fixture tidak ditemukan.");
    const rows = await db.insert(coverage).values([
      { categoryId: 1, regionCode: "3201010", regencyCode: "3201", status: "queued" },
      { categoryId: 2, regionCode: "3201020", regencyCode: "3201", status: "queued" },
    ]).returning({ id: coverage.id }).all();
    await db.insert(jobs).values([
      { type: "scrape", coverageId: rows[0]!.id, status: "queued", requestedBy: user.id, createdAt: now - 2 },
      { type: "scrape", coverageId: rows[1]!.id, status: "running", requestedBy: user.id, createdAt: now - 1 },
    ]);

    const response = await app.request(
      "/api/requests?status=queued&region_code=3201&category_id=1",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    expect(response.status).toBe(200);
    const body = await response.json() as {
      data: {
        items: Array<{ status: string; coverage: { category_id: number; regency_code: string } }>;
        summary: {
          categories: Array<{ id: number; slug: string; name: string; count: number }>;
        };
      };
    };
    expect(body.data.items).toHaveLength(1);
    expect(body.data.items[0]).toMatchObject({
      status: "queued",
      coverage: { category_id: 1, regency_code: "3201" },
    });
    expect(body.data.summary.categories).toEqual([
      { id: 1, slug: "fast-category", name: "Kategori Cepat", count: 1 },
      { id: 2, slug: "stable-category", name: "Kategori Stabil", count: 1 },
    ]);
  });

  it("rejects a request cursor used with different filters", async () => {
    const user = await db.select({ id: users.id }).from(users)
      .where(eq(users.email, "approved@example.test")).get();
    if (!user) throw new Error("Akun fixture tidak ditemukan.");
    const rows = await db.insert(coverage).values([
      {
        categoryId: 1,
        regionCode: "3201010",
        regencyCode: "3201",
        status: "queued",
      },
      {
        categoryId: 2,
        regionCode: "3201020",
        regencyCode: "3201",
        status: "queued",
      },
    ]).returning({ id: coverage.id }).all();
    if (rows.length !== 2) throw new Error("Coverage fixture gagal dibuat.");
    await db.insert(jobs).values([
      { type: "scrape", coverageId: rows[0]!.id, status: "queued", requestedBy: user.id, createdAt: now - 2 },
      { type: "scrape", coverageId: rows[1]!.id, status: "queued", requestedBy: user.id, createdAt: now - 1 },
    ]);

    const first = await app.request(
      "/api/requests?status=queued&limit=1",
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    const firstBody = await first.json() as { data: { next_cursor: string | null } };
    expect(firstBody.data.next_cursor).toEqual(expect.any(String));

    const mismatched = await app.request(
      `/api/requests?status=failed&limit=1&cursor=${encodeURIComponent(firstBody.data.next_cursor!)}`,
      { headers: sessionHeaders(approvedToken) },
      testEnvironment(),
    );
    expect(mismatched.status).toBe(400);
    expect(await mismatched.json()).toMatchObject({ ok: false, error: "Cursor request tidak valid." });
  });

  it("returns 400 when regency_code has no child district", async () => {
    await db.insert(regions).values({
      code: "9901",
      level: 2,
      parentCode: "32",
      name: "Kosong",
      nameNorm: "kosong",
      kind: "kabupaten",
    });
    const response = await postRequest(approvedToken, {
      category_id: 1,
      regency_code: "9901",
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      ok: false,
      error: "Tidak ada kecamatan di wilayah ini.",
    });
  });
});