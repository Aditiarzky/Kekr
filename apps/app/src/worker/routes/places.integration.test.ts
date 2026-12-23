import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";

const mocks = vi.hoisted(() => ({ createDatabase: vi.fn() }));
vi.mock("../db/index.js", () => ({ createDatabase: mocks.createDatabase }));

import { Hono } from "hono";
import * as schema from "../db/schema.js";
import type { Database } from "../db/index.js";
import { createSession, SESSION_COOKIE_NAME } from "../services/session.service.js";
import type { AppEnv } from "../types.js";
import { placesRoutes } from "./places.routes.js";

const env = {
  TURSO_DATABASE_URL: "libsql://places-test.turso.io",
  TURSO_AUTH_TOKEN: "places-test-token",
};

function headers(token: string) {
  return { Cookie: `${SESSION_COOKIE_NAME}=${token}` };
}

describe("places API integration", () => {
  let client: ReturnType<typeof createClient>;
  let db: Database;
  let app: Hono<AppEnv>;
  let approvedToken: string;
  let adminToken: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    // Berkas sementara: transaksi libSQL membuka koneksi baru, sehingga :memory: hilang.
    client = createClient({ url: `file:${join(mkdtempSync(join(tmpdir(), "places-")), "test.db")}` });
    db = drizzle(client, { schema });
    mocks.createDatabase.mockReturnValue(db);

    await client.executeMultiple(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE,
        google_sub TEXT NOT NULL UNIQUE, name TEXT NOT NULL, avatar_url TEXT,
        purpose TEXT, role TEXT NOT NULL DEFAULT 'user', status TEXT NOT NULL DEFAULT 'pending',
        quota_requests_monthly INTEGER, quota_export_monthly INTEGER, reviewed_by INTEGER,
        reviewed_at INTEGER, review_note TEXT, updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
        created_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
      CREATE TABLE sessions (
        id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
      CREATE TABLE regions (
        code TEXT PRIMARY KEY, level INTEGER NOT NULL, parent_code TEXT,
        name TEXT NOT NULL, name_norm TEXT NOT NULL, kind TEXT
      );
      CREATE TABLE categories (
        id INTEGER PRIMARY KEY, slug TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
        query_template TEXT NOT NULL, freshness_group TEXT NOT NULL DEFAULT 'default',
        is_active INTEGER NOT NULL DEFAULT 1
      );
      CREATE TABLE user_monitored_regions (
        user_id INTEGER NOT NULL,
        region_code TEXT NOT NULL,
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        PRIMARY KEY (user_id, region_code)
      );
      CREATE TABLE coverage (
        id INTEGER PRIMARY KEY, category_id INTEGER NOT NULL, region_code TEXT NOT NULL,
        regency_code TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued',
        last_fetched_at INTEGER, result_count INTEGER,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()), UNIQUE (category_id, region_code)
      );
      CREATE TABLE coverage_places (
        coverage_id INTEGER NOT NULL, place_id INTEGER NOT NULL,
        PRIMARY KEY (coverage_id, place_id)
      );
      CREATE TABLE user_place_watches (
        user_id INTEGER NOT NULL,
        place_id INTEGER NOT NULL,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        PRIMARY KEY (user_id, place_id)
      );
      CREATE TABLE settings (
        key TEXT PRIMARY KEY, value TEXT NOT NULL, description TEXT,
        updated_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
      CREATE TABLE usage_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, kind TEXT NOT NULL,
        amount INTEGER NOT NULL DEFAULT 1, period TEXT NOT NULL, ref_job_id INTEGER,
        created_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
      CREATE TABLE places (
        id INTEGER PRIMARY KEY AUTOINCREMENT, place_id TEXT NOT NULL UNIQUE, cid TEXT,
        title TEXT NOT NULL, category_raw TEXT, address TEXT, borough_raw TEXT,
        region_code TEXT, regency_code TEXT, region_match TEXT NOT NULL DEFAULT 'unmatched',
        latitude REAL, longitude REAL, phone TEXT, website_raw TEXT,
        website_type TEXT NOT NULL DEFAULT 'none', thumbnail_url TEXT,
        review_count INTEGER NOT NULL DEFAULT 0, review_rating REAL, last_review_at INTEGER,
        has_thumbnail INTEGER NOT NULL DEFAULT 0, has_hours INTEGER NOT NULL DEFAULT 0,
        has_about INTEGER NOT NULL DEFAULT 0, raw_json TEXT,
        first_seen_at INTEGER NOT NULL DEFAULT (unixepoch()),
        last_fetched_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
    `);

    const user = await db.insert(schema.users).values({
      email: "approved@example.test",
      googleSub: "approved-sub",
      name: "Approved User",
      status: "approved",
    }).returning({ id: schema.users.id }).get();
    if (!user) throw new Error("Gagal membuat fixture akun.");
    approvedToken = (await createSession(db, user.id)).token;
    const admin = await db.insert(schema.users).values({
      email: "admin@example.test",
      googleSub: "admin-sub",
      name: "Admin User",
      role: "admin",
      status: "approved",
    }).returning({ id: schema.users.id }).get();
    if (!admin) throw new Error("Gagal membuat fixture admin.");
    adminToken = (await createSession(db, admin.id)).token;

    await db.insert(schema.regions).values([
      { code: "3201", level: 2, parentCode: "32", name: "Jepara", nameNorm: "jepara", kind: "kabupaten" },
      { code: "3201010", level: 3, parentCode: "3201", name: "Kedung", nameNorm: "kedung" },
    ]);
    await db.insert(schema.userMonitoredRegions).values({
      userId: user.id,
      regionCode: "3201",
      isDefault: 1,
    });
    await db.insert(schema.categories).values([
      { id: 1, slug: "warung", name: "Warung", queryTemplate: "internal:{region}", isActive: 1 },
      { id: 2, slug: "inactive", name: "Inactive", queryTemplate: "internal:{region}", isActive: 0 },
    ]);
    await db.insert(schema.coverage).values({
      id: 1,
      categoryId: 1,
      regionCode: "3201010",
      regencyCode: "3201",
      status: "done",
      lastFetchedAt: 123,
      resultCount: 3,
    });

    const inserted = await db.insert(schema.places).values([
      { placeId: "p-1", title: "Usaha A", regionCode: "3201010", regencyCode: "3201", regionMatch: "matched", websiteType: "website" },
      { placeId: "p-2", title: "Usaha B", regionCode: "3201010", regencyCode: "3201", regionMatch: "review", websiteType: "instagram" },
      { placeId: "p-3", title: "Usaha C", regionCode: "3201010", regencyCode: "3201", regionMatch: "matched", websiteType: "none" },
    ]).returning({ id: schema.places.id }).all();
    await db.insert(schema.coveragePlaces).values(
      inserted.map(({ id }) => ({ coverageId: 1, placeId: id })),
    ).run();

    app = new Hono<AppEnv>();
    app.route("/api/places", placesRoutes);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await client.close();
  });

  it("returns only places connected to the selected coverage with stable cursor pages", async () => {
    const first = await app.request(
      "/api/places?region_code=3201&category_id=1&limit=2",
      { headers: headers(approvedToken) },
      env,
    );
    expect(first.status).toBe(200);
    const firstBody = await first.json() as {
      ok: boolean;
      data: { items: Array<{ id: number; place_id: string }>; next_cursor: string | null };
    };
    expect(firstBody.data.items.map((row) => row.place_id)).toEqual(["p-1", "p-2"]);
    expect(firstBody.data.next_cursor).toEqual(expect.any(String));

    const next = await app.request(
      `/api/places?region_code=3201&category_id=1&limit=2&cursor=${firstBody.data.next_cursor}`,
      { headers: headers(approvedToken) },
      env,
    );
    const nextBody = await next.json() as {
      data: { items: Array<{ place_id: string }>; next_cursor: string | null };
    };
    expect(nextBody.data.items.map((row) => row.place_id)).toEqual(["p-3"]);
    expect(nextBody.data.next_cursor).toBeNull();
  });

  it("sorts by digital score across pages and summarizes every result", async () => {
    const url = "/api/places?region_code=3201&category_id=1&sort=score_desc&limit=2";
    const first = await app.request(url, { headers: headers(approvedToken) }, env);
    const firstBody = await first.json() as {
      data: { items: { place_id: string; digital_score: number }[]; next_cursor: string; summary: unknown };
    };
    expect(firstBody.data.items.map((row) => [row.place_id, row.digital_score]))
      .toEqual([["p-1", 30], ["p-2", 10]]);
    expect(firstBody.data.summary).toEqual({
      total: 3,
      average_score: 13,
      tiers: { untouched: 2, basic: 1, growing: 0, mature: 0 },
    });
    const next = await app.request(`${url}&cursor=${firstBody.data.next_cursor}`, { headers: headers(approvedToken) }, env);
    const nextBody = await next.json() as { data: { items: { place_id: string }[] } };
    expect(nextBody.data.items.map((row) => row.place_id)).toEqual(["p-3"]);
  });

  it("exports CSV and charges the monthly row quota", async () => {
    await db.insert(schema.settings).values({ key: "quota.export.monthly_rows", value: "4" });
    const url = "/api/places/export?region_code=3201&category_id=1";
    const first = await app.request(url, { headers: headers(approvedToken) }, env);
    expect(first.status).toBe(200);
    expect((await first.text()).split("\r\n")).toHaveLength(4);
    const second = await app.request(url, { headers: headers(approvedToken) }, env);
    expect(second.status).toBe(429);
    const admin = await app.request(url, { headers: headers(adminToken) }, env);
    expect(admin.status).toBe(200);
  });

  it("applies website and region-match filters", async () => {
    const response = await app.request(
      "/api/places?region_code=3201010&category_id=1&website_type=instagram&region_match=review",
      { headers: headers(approvedToken) },
      env,
    );
    const body = await response.json() as { data: { items: Array<{ place_id: string }> } };
    expect(body.data.items.map((row) => row.place_id)).toEqual(["p-2"]);
  });

  it("rejects malformed or unsupported query values", async () => {
    for (const query of [
      "region_code=3201",
      "region_code=3201&category_id=1&cursor=invalid",
      "region_code=3201&category_id=1&limit=51",
      "region_code=3201&category_id=1&website_type=%3Cscript%3E",
    ]) {
      const response = await app.request(
        `/api/places?${query}`,
        { headers: headers(approvedToken) },
        env,
      );
      expect(response.status).toBe(400);
    }
  });

  it("returns 404 for unknown regions, inactive categories, and places", async () => {
    const unknownRegion = await app.request(
      "/api/places?region_code=9999&category_id=1",
      { headers: headers(approvedToken) },
      env,
    );
    expect(unknownRegion.status).toBe(404);

    const inactiveCategory = await app.request(
      "/api/places?region_code=3201&category_id=2",
      { headers: headers(approvedToken) },
      env,
    );
    expect(inactiveCategory.status).toBe(404);

    const missingPlace = await app.request(
      "/api/places/999",
      { headers: headers(approvedToken) },
      env,
    );
    expect(missingPlace.status).toBe(404);
  });

  it("enforces monitored regencies for users and bypasses them for admins", async () => {
    await db.delete(schema.userMonitoredRegions);

    const userList = await app.request(
      "/api/places?region_code=3201&category_id=1",
      { headers: headers(approvedToken) },
      env,
    );
    expect(userList.status).toBe(403);

    const userDetail = await app.request(
      "/api/places/1",
      { headers: headers(approvedToken) },
      env,
    );
    expect(userDetail.status).toBe(404);

    const adminList = await app.request(
      "/api/places?region_code=3201&category_id=1",
      { headers: headers(adminToken) },
      env,
    );
    expect(adminList.status).toBe(200);

    const adminDetail = await app.request(
      "/api/places/1",
      { headers: headers(adminToken) },
      env,
    );
    expect(adminDetail.status).toBe(200);
  });

  it("returns safe place detail with related coverage and requires a session", async () => {
    const detail = await app.request(
      "/api/places/1",
      { headers: headers(approvedToken) },
      env,
    );
    expect(detail.status).toBe(200);
    const body = await detail.json() as {
      data: Record<string, unknown> & { coverages: Array<Record<string, unknown>> };
    };
    expect(body.data).toMatchObject({
      id: 1,
      place_id: "p-1",
      title: "Usaha A",
      coverages: [{
        category_id: 1,
        category_name: "Warung",
        region_code: "3201010",
        region_name: "Kedung",
      }],
    });
    expect(body.data).not.toHaveProperty("raw_json");
    expect(body.data).not.toHaveProperty("rawJson");

    const anonymous = await app.request(
      "/api/places?region_code=3201&category_id=1",
      {},
      env,
    );
    expect(anonymous.status).toBe(401);
  });

  it("watches and unwatches a place idempotently", async () => {
    const firstWatch = await app.request(
      "/api/places/1/watch",
      { method: "POST", headers: headers(approvedToken) },
      env,
    );
    expect(firstWatch.status).toBe(200);
    expect(await firstWatch.json()).toMatchObject({
      ok: true,
      data: { place_id: 1, is_watched: true },
    });

    const repeatedWatch = await app.request(
      "/api/places/1/watch",
      { method: "POST", headers: headers(approvedToken) },
      env,
    );
    expect(repeatedWatch.status).toBe(200);

    const watchedList = await app.request(
      "/api/places?region_code=3201&category_id=1&watched=true",
      { headers: headers(approvedToken) },
      env,
    );
    expect(watchedList.status).toBe(200);
    const watchedBody = await watchedList.json() as {
      data: { items: Array<{ place_id: string; is_watched: boolean }> };
    };
    expect(watchedBody.data.items.map((item) => item.place_id)).toEqual(["p-1"]);
    expect(watchedBody.data.items[0]?.is_watched).toBe(true);

    const unwatch = await app.request(
      "/api/places/1/watch",
      { method: "DELETE", headers: headers(approvedToken) },
      env,
    );
    expect(unwatch.status).toBe(200);
    expect(await unwatch.json()).toMatchObject({
      ok: true,
      data: { place_id: 1, is_watched: false },
    });

    const repeatedUnwatch = await app.request(
      "/api/places/1/watch",
      { method: "DELETE", headers: headers(approvedToken) },
      env,
    );
    expect(repeatedUnwatch.status).toBe(200);
  });
});
