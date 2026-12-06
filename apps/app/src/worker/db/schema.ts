import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const epochNow = () => sql`(unixepoch())`;

export const users = sqliteTable(
  "users",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    email: text("email").notNull().unique().$type<string>(),
    googleSub: text("google_sub").notNull().unique(),
    name: text("name").notNull(),
    avatarUrl: text("avatar_url"),
    purpose: text("purpose"),
    role: text("role").notNull().default("user"),
    status: text("status").notNull().default("pending"),
    quotaRequestsMonthly: integer("quota_requests_monthly"),
    quotaExportMonthly: integer("quota_export_monthly"),
    reviewedBy: integer("reviewed_by").references((): any => users.id),
    reviewedAt: integer("reviewed_at"),
    reviewNote: text("review_note"),
    updatedAt: integer("updated_at")
      .notNull()
      .$defaultFn(() => Math.floor(Date.now() / 1000))
      .$onUpdateFn(() => Math.floor(Date.now() / 1000)),
    createdAt: integer("created_at").notNull().default(epochNow()),
  },
  (t) => [
    index("idx_users_status").on(t.status),
    // Index untuk mempercepat orderBy(desc(users.createdAt), desc(users.id))
    index("idx_users_created_id").on(t.createdAt, t.id),
    check("ck_users_role", sql`${t.role} IN ('user','admin')`),
    check(
      "ck_users_status",
      sql`${t.status} IN ('pending','approved','rejected','suspended')`,
    ),
  ],
);

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer("expires_at").notNull(),
    createdAt: integer("created_at").notNull().default(epochNow()),
  },
  (t) => [index("idx_sessions_user").on(t.userId)],
);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  description: text("description"),
  updatedAt: integer("updated_at").notNull().default(epochNow()),
});

export const regions = sqliteTable(
  "regions",
  {
    code: text("code").primaryKey(),
    level: integer("level").notNull(),
    parentCode: text("parent_code").references((): any => regions.code),
    name: text("name").notNull(),
    nameNorm: text("name_norm").notNull(),
    kind: text("kind"),
  },
  (t) => [
    index("idx_regions_parent").on(t.parentCode),
    index("idx_regions_level_norm").on(t.level, t.nameNorm),
    check("ck_regions_level", sql`${t.level} IN (1,2,3)`),
    check(
      "ck_regions_kind",
      sql`${t.kind} IS NULL OR ${t.kind} IN ('kabupaten','kota')`,
    ),
  ],
);

export const userMonitoredRegions = sqliteTable(
  "user_monitored_regions",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    regionCode: text("region_code")
      .notNull()
      .references(() => regions.code, { onDelete: "cascade" }),
    isDefault: integer("is_default").notNull().default(0),
    createdAt: integer("created_at").notNull().default(epochNow()),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.regionCode] }),
    index("idx_user_monitored_regions_region").on(t.regionCode, t.userId),
    uniqueIndex("uq_user_monitored_regions_default")
      .on(t.userId)
      .where(sql`${t.isDefault} = 1`),
    check("ck_user_monitored_regions_is_default", sql`${t.isDefault} IN (0,1)`),
  ],
);

export const categories = sqliteTable(
  "categories",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    queryTemplate: text("query_template").notNull(),
    freshnessGroup: text("freshness_group").notNull().default("default"),
    isActive: integer("is_active").notNull().default(1),
  },
  (t) => [
    check(
      "ck_categories_freshness_group",
      sql`${t.freshnessGroup} IN ('fast','stable','default')`,
    ),
  ],
);

export const runners = sqliteTable("runners", {
  id: text("id").primaryKey(),
  tokenHash: text("token_hash").notNull(),
  version: text("version"),
  lastSeenAt: integer("last_seen_at"),
  createdAt: integer("created_at").notNull().default(epochNow()),
});

export const coverage = sqliteTable(
  "coverage",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id),
    regionCode: text("region_code")
      .notNull()
      .references(() => regions.code),
    regencyCode: text("regency_code")
      .notNull()
      .references(() => regions.code),
    status: text("status").notNull().default("queued"),
    lastFetchedAt: integer("last_fetched_at"),
    resultCount: integer("result_count"),
    createdAt: integer("created_at").notNull().default(epochNow()),
  },
  (t) => [
    uniqueIndex("uq_coverage_category_region").on(t.categoryId, t.regionCode),
    index("idx_coverage_regency").on(t.regencyCode, t.categoryId),
    check(
      "ck_coverage_status",
      sql`${t.status} IN ('queued','running','done','failed')`,
    ),
  ],
);

export const jobs = sqliteTable(
  "jobs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    type: text("type").notNull(),
    coverageId: integer("coverage_id").references(() => coverage.id, {
      onDelete: "cascade",
    }),
    payloadJson: text("payload_json").notNull().default("{}"),
    status: text("status").notNull().default("queued"),
    priority: integer("priority").notNull().default(0),
    requestedBy: integer("requested_by").references(() => users.id),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    runnerId: text("runner_id").references(() => runners.id),
    leaseExpiresAt: integer("lease_expires_at"),
    error: text("error"),
    resultCount: integer("result_count"),
    createdAt: integer("created_at").notNull().default(epochNow()),
    startedAt: integer("started_at"),
    finishedAt: integer("finished_at"),
  },
  (t) => [
    index("idx_jobs_claim").on(t.status, t.priority, t.createdAt),
    // Covering index: mencakup filter (requestedBy) dan semua kolom yang dihitung
    index("idx_jobs_user_stats").on(
      t.requestedBy,
      t.status,
      t.type,
      t.resultCount,
      t.createdAt,
    ),
    uniqueIndex("uq_jobs_scrape_active")
      .on(t.coverageId)
      .where(sql`${t.type} = 'scrape' AND ${t.status} IN ('queued','running')`),
    check("ck_jobs_type", sql`${t.type} IN ('scrape','enrich')`),
    check(
      "ck_jobs_status",
      sql`${t.status} IN ('queued','running','done','failed','cancelled')`,
    ),
  ],
);

export const jobWatchers = sqliteTable(
  "job_watchers",
  {
    jobId: integer("job_id")
      .notNull()
      .references(() => jobs.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.jobId, t.userId] }),
    index("idx_job_watchers_user").on(t.userId),
  ],
);

export const usageLog = sqliteTable(
  "usage_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    amount: integer("amount").notNull().default(1),
    period: text("period").notNull(),
    refJobId: integer("ref_job_id").references(() => jobs.id, {
      onDelete: "set null",
    }),
    createdAt: integer("created_at").notNull().default(epochNow()),
  },
  (t) => [
    index("idx_usage_user_period").on(t.userId, t.kind, t.period),
    check("ck_usage_kind", sql`${t.kind} IN ('data_request','export_rows')`),
  ],
);

export const places = sqliteTable(
  "places",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    placeId: text("place_id").notNull().unique(),
    cid: text("cid"),
    title: text("title").notNull(),
    categoryRaw: text("category_raw"),
    address: text("address"),
    boroughRaw: text("borough_raw"),
    regionCode: text("region_code").references(() => regions.code),
    regencyCode: text("regency_code").references(() => regions.code),
    regionMatch: text("region_match").notNull().default("unmatched"),
    latitude: real("latitude"),
    longitude: real("longitude"),
    phone: text("phone"),
    websiteRaw: text("website_raw"),
    websiteType: text("website_type").notNull().default("none"),
    thumbnailUrl: text("thumbnail_url"),
    reviewCount: integer("review_count").notNull().default(0),
    reviewRating: real("review_rating"),
    lastReviewAt: integer("last_review_at"),
    hasThumbnail: integer("has_thumbnail").notNull().default(0),
    hasHours: integer("has_hours").notNull().default(0),
    hasAbout: integer("has_about").notNull().default(0),
    rawJson: text("raw_json"),
    firstSeenAt: integer("first_seen_at").notNull().default(epochNow()),
    lastFetchedAt: integer("last_fetched_at").notNull().default(epochNow()),
  },
  (t) => [
    index("idx_places_region").on(t.regionCode),
    index("idx_places_regency").on(t.regencyCode),
    index("idx_places_review").on(t.reviewCount, t.reviewRating),
    index("idx_places_match")
      .on(t.regionMatch)
      .where(sql`${t.regionMatch} <> 'matched'`),
    check(
      "ck_places_region_match",
      sql`${t.regionMatch} IN ('matched','unmatched','review')`,
    ),
    check(
      "ck_places_website_type",
      sql`${t.websiteType} IN ('none','website','instagram','facebook','tiktok','whatsapp','linkinbio','marketplace','other')`,
    ),
  ],
);

export const userPlaceWatches = sqliteTable(
  "user_place_watches",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    placeId: integer("place_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
    createdAt: integer("created_at").notNull().default(epochNow()),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.placeId] }),
    index("idx_user_place_watches_place").on(t.placeId, t.userId),
  ],
);

export const coveragePlaces = sqliteTable(
  "coverage_places",
  {
    coverageId: integer("coverage_id")
      .notNull()
      .references(() => coverage.id, { onDelete: "cascade" }),
    placeId: integer("place_id")
      .notNull()
      .references(() => places.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ columns: [t.coverageId, t.placeId] }),
    index("idx_coverage_places_place").on(t.placeId),
  ],
);

export const enrichment = sqliteTable(
  "enrichment",
  {
    placeId: integer("place_id")
      .primaryKey()
      .references(() => places.id, { onDelete: "cascade" }),
    websiteStatus: text("website_status").notNull().default("unchecked"),
    instagramUrl: text("instagram_url"),
    facebookUrl: text("facebook_url"),
    tiktokUrl: text("tiktok_url"),
    whatsapp: text("whatsapp"),
    marketplaceJson: text("marketplace_json"),
    detectionSource: text("detection_source"),
    confidence: real("confidence"),
    needsReview: integer("needs_review").notNull().default(0),
    enrichedAt: integer("enriched_at"),
  },
  (t) => [
    check(
      "ck_enrichment_website_status",
      sql`${t.websiteStatus} IN ('unchecked','none','alive','dead')`,
    ),
    check(
      "ck_enrichment_detection_source",
      sql`${t.detectionSource} IS NULL OR ${t.detectionSource} IN ('website_field','crawl','search','manual')`,
    ),
    check(
      "ck_enrichment_confidence",
      sql`${t.confidence} IS NULL OR ${t.confidence} BETWEEN 0 AND 1`,
    ),
  ],
);

export const scores = sqliteTable(
  "scores",
  {
    placeId: integer("place_id")
      .primaryKey()
      .references(() => places.id, { onDelete: "cascade" }),
    scoreVersion: integer("score_version").notNull(),
    computedAt: integer("computed_at").notNull(),
    skorOnline: integer("skor_online").notNull(),
    skorKontak: integer("skor_kontak").notNull(),
    skorProfil: integer("skor_profil").notNull(),
    skorReputasi: integer("skor_reputasi").notNull(),
    skorTotal: integer("skor_total").notNull(),
    tingkatan: text("tingkatan").notNull(),
    peluang: integer("peluang").notNull(),
    breakdownJson: text("breakdown_json"),
  },
  (t) => [
    index("idx_scores_peluang").on(t.peluang),
    index("idx_scores_tingkat").on(t.tingkatan),
    check("ck_scores_skor_total", sql`${t.skorTotal} BETWEEN 0 AND 100`),
    check("ck_scores_peluang", sql`${t.peluang} BETWEEN 0 AND 100`),
    check(
      "ck_scores_tingkatan",
      sql`${t.tingkatan} IN ('belum_digital','pemula','berkembang','aktif','matang')`,
    ),
  ],
);
