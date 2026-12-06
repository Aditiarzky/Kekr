import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { eq } from "drizzle-orm";
import * as schema from "../db/schema.js";
import {
  coverage,
  coveragePlaces,
  jobs,
  places,
  regions,
  runners,
} from "../db/schema.js";
import type { Database } from "../db/index.js";
import type { AppEnv } from "../types.js";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { runnerRoutes } from "./runner.routes.js";

const runnerId = "runner-integration";
const runnerToken = "integration-only-runner-token";

function createTestApp(db: Database) {
  const app = new Hono<AppEnv>();
  app.use("*", async (c, next) => {
    c.set("db", db);
    await next();
  });
  app.route("/api/runner", runnerRoutes);
  app.onError((error, c) => {
    if (error instanceof HTTPException) return c.json({ error: error.message }, error.status);
    console.error("Runner results integration error", error);
    return c.json({ error: "Terjadi kesalahan internal." }, 500);
  });
  return app;
}

async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function requestHeaders(token = runnerToken) {
  return {
    Authorization: `Bearer ${token}`,
    "X-Runner-Id": runnerId,
    "Content-Type": "application/json",
  };
}

const placeResult = {
  place_id: "place-1",
  cid: "cid-1",
  title: "Warung Mayong",
  category: "Warung",
  address: "Jalan Mayong",
  borough: "Sawah, mayong raya indah, Kecamatan Mayong",
  latitude: -6.75,
  longitude: 110.78,
  phone: "08123456789",
  website: "https://instagram.com/warung",
  thumbnail_url: "https://images.example.test/place.jpg",
  review_count: 7,
  review_rating: 4.5,
  last_review_at: 1_735_789_445,
  has_thumbnail: true,
  has_hours: true,
  has_about: false,
};

describe("runner scrape results integration", () => {
  let client: ReturnType<typeof createClient>;
  let db: Database;
  let app: Hono<AppEnv>;

  beforeEach(async () => {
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
    await client.executeMultiple(`
      CREATE TABLE runners (
        id TEXT PRIMARY KEY,
        token_hash TEXT NOT NULL,
        version TEXT,
        last_seen_at INTEGER,
        created_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
      CREATE TABLE settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        description TEXT,
        updated_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
      CREATE TABLE regions (
        code TEXT PRIMARY KEY,
        level INTEGER NOT NULL,
        parent_code TEXT,
        name TEXT NOT NULL,
        name_norm TEXT NOT NULL,
        kind TEXT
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
      CREATE TABLE places (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        place_id TEXT NOT NULL UNIQUE,
        cid TEXT,
        title TEXT NOT NULL,
        category_raw TEXT,
        address TEXT,
        borough_raw TEXT,
        region_code TEXT,
        regency_code TEXT,
        region_match TEXT NOT NULL DEFAULT 'unmatched',
        latitude REAL,
        longitude REAL,
        phone TEXT,
        website_raw TEXT,
        website_type TEXT NOT NULL DEFAULT 'none',
        thumbnail_url TEXT,
        review_count INTEGER NOT NULL DEFAULT 0,
        review_rating REAL,
        last_review_at INTEGER,
        has_thumbnail INTEGER NOT NULL DEFAULT 0,
        has_hours INTEGER NOT NULL DEFAULT 0,
        has_about INTEGER NOT NULL DEFAULT 0,
        raw_json TEXT,
        first_seen_at INTEGER NOT NULL DEFAULT (unixepoch()),
        last_fetched_at INTEGER NOT NULL DEFAULT (unixepoch())
      );
      CREATE TABLE coverage_places (
        coverage_id INTEGER NOT NULL,
        place_id INTEGER NOT NULL,
        PRIMARY KEY (coverage_id, place_id)
      );
    `);

    await db.insert(runners).values({
      id: runnerId,
      tokenHash: await hashToken(runnerToken),
    });
    await db.insert(regions).values([
      { code: "3201", level: 2, parentCode: null, name: "Jepara", nameNorm: "jepara" },
      { code: "3201010", level: 3, parentCode: "3201", name: "Mayong", nameNorm: "mayong" },
      { code: "3201020", level: 3, parentCode: "3201", name: "Batealit", nameNorm: "batealit" },
    ]);
    await db.insert(coverage).values({
      id: 1,
      categoryId: 1,
      regionCode: "3201010",
      regencyCode: "3201",
      status: "running",
    });
    await db.insert(jobs).values([
      {
        id: 1,
        type: "scrape",
        coverageId: 1,
        status: "running",
        runnerId,
        attempts: 1,
      },
      {
        id: 2,
        type: "scrape",
        coverageId: 1,
        status: "running",
        runnerId: "another-runner",
        attempts: 1,
      },
      {
        id: 3,
        type: "enrich",
        coverageId: 1,
        status: "running",
        runnerId,
        attempts: 1,
      },
    ]);
    app = createTestApp(db);
  });

  afterEach(async () => {
    await client.close();
  });

  it("returns an empty queue cleanly and claims a queued scrape job", async () => {
    const emptyQueue = await app.request("/api/runner/jobs/claim", {
      method: "POST",
      headers: requestHeaders(),
      body: "{}",
    });
    expect(emptyQueue.status).toBe(204);

    await db.insert(jobs).values({
      id: 4,
      type: "scrape",
      coverageId: 1,
      payloadJson: JSON.stringify({ query: "toko di Mayong" }),
      status: "queued",
    }).run();

    const claimedResponse = await app.request("/api/runner/jobs/claim", {
      method: "POST",
      headers: requestHeaders(),
      body: "{}",
    });
    expect(claimedResponse.status).toBe(200);
    const responseBody = await claimedResponse.json() as {
      job: {
        id: number;
        type: string;
        lease_seconds: number;
        attempts: number;
        payload: unknown;
      };
    };
    expect(responseBody.job).toMatchObject({
      id: 4,
      type: "scrape",
      lease_seconds: 900,
      attempts: 1,
      payload: { query: "toko di Mayong" },
    });
    expect(await db.select().from(jobs).where(eq(jobs.id, 4)).get()).toMatchObject({
      status: "running",
      runnerId,
    });
  });

  it("upserts places and coverage links idempotently and derives server-owned fields", async () => {
    const body = JSON.stringify({ places: [placeResult, placeResult] });
    const first = await app.request("/api/runner/jobs/1/results", {
      method: "POST",
      headers: requestHeaders(),
      body,
    });
    const replay = await app.request("/api/runner/jobs/1/results", {
      method: "POST",
      headers: requestHeaders(),
      body,
    });

    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ received: 2, upserted: 1 });
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual({ received: 2, upserted: 1 });

    const savedPlace = await db.select().from(places)
      .where(eq(places.placeId, placeResult.place_id)).get();
    const linkedPlaces = await db.select().from(coveragePlaces).all();
    expect(savedPlace).toMatchObject({
      title: "Warung Mayong",
      regionCode: "3201010",
      regencyCode: "3201",
      regionMatch: "matched",
      websiteType: "instagram",
      thumbnailUrl: "https://images.example.test/place.jpg",
      reviewCount: 7,
      hasThumbnail: 1,
      hasHours: 1,
    });
    expect(linkedPlaces).toHaveLength(1);
  });

  it("rejects jobs not owned by this runner and non-scrape jobs without writes", async () => {
    const body = JSON.stringify({ places: [placeResult] });
    const wrongOwner = await app.request("/api/runner/jobs/2/results", {
      method: "POST",
      headers: requestHeaders(),
      body,
    });
    const wrongType = await app.request("/api/runner/jobs/3/results", {
      method: "POST",
      headers: requestHeaders(),
      body,
    });

    expect(wrongOwner.status).toBe(409);
    expect(wrongType.status).toBe(409);
    expect(await db.select().from(places).all()).toHaveLength(0);
    expect(await db.select().from(coveragePlaces).all()).toHaveLength(0);
  });
});
