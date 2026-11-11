CREATE TABLE `categories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`query_template` text NOT NULL,
	`freshness_group` text DEFAULT 'default' NOT NULL,
	`is_active` integer DEFAULT 1 NOT NULL,
	CONSTRAINT "ck_categories_freshness_group" CHECK("categories"."freshness_group" IN ('fast','stable','default'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_slug_unique` ON `categories` (`slug`);--> statement-breakpoint
CREATE TABLE `coverage` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`category_id` integer NOT NULL,
	`region_code` text NOT NULL,
	`regency_code` text NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`last_fetched_at` integer,
	`result_count` integer,
	`created_at` integer DEFAULT (cast(strftime('%s','now') as integer)) NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`region_code`) REFERENCES `regions`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`regency_code`) REFERENCES `regions`(`code`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "ck_coverage_status" CHECK("coverage"."status" IN ('queued','running','done','failed'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_coverage_category_region` ON `coverage` (`category_id`,`region_code`);--> statement-breakpoint
CREATE INDEX `idx_coverage_regency` ON `coverage` (`regency_code`,`category_id`);--> statement-breakpoint
CREATE TABLE `coverage_places` (
	`coverage_id` integer NOT NULL,
	`place_id` integer NOT NULL,
	PRIMARY KEY(`coverage_id`, `place_id`),
	FOREIGN KEY (`coverage_id`) REFERENCES `coverage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_coverage_places_place` ON `coverage_places` (`place_id`);--> statement-breakpoint
CREATE TABLE `enrichment` (
	`place_id` integer PRIMARY KEY NOT NULL,
	`website_status` text DEFAULT 'unchecked' NOT NULL,
	`instagram_url` text,
	`facebook_url` text,
	`tiktok_url` text,
	`whatsapp` text,
	`marketplace_json` text,
	`detection_source` text,
	`confidence` real,
	`needs_review` integer DEFAULT 0 NOT NULL,
	`enriched_at` integer,
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "ck_enrichment_website_status" CHECK("enrichment"."website_status" IN ('unchecked','none','alive','dead')),
	CONSTRAINT "ck_enrichment_detection_source" CHECK("enrichment"."detection_source" IS NULL OR "enrichment"."detection_source" IN ('website_field','crawl','search','manual')),
	CONSTRAINT "ck_enrichment_confidence" CHECK("enrichment"."confidence" IS NULL OR "enrichment"."confidence" BETWEEN 0 AND 1)
);
--> statement-breakpoint
CREATE TABLE `job_watchers` (
	`job_id` integer NOT NULL,
	`user_id` integer NOT NULL,
	PRIMARY KEY(`job_id`, `user_id`),
	FOREIGN KEY (`job_id`) REFERENCES `jobs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_job_watchers_user` ON `job_watchers` (`user_id`);--> statement-breakpoint
CREATE TABLE `jobs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`coverage_id` integer,
	`payload_json` text DEFAULT '{}' NOT NULL,
	`status` text DEFAULT 'queued' NOT NULL,
	`priority` integer DEFAULT 0 NOT NULL,
	`requested_by` integer,
	`attempts` integer DEFAULT 0 NOT NULL,
	`max_attempts` integer DEFAULT 3 NOT NULL,
	`runner_id` text,
	`lease_expires_at` integer,
	`error` text,
	`result_count` integer,
	`created_at` integer DEFAULT (cast(strftime('%s','now') as integer)) NOT NULL,
	`started_at` integer,
	`finished_at` integer,
	FOREIGN KEY (`coverage_id`) REFERENCES `coverage`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`requested_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`runner_id`) REFERENCES `runners`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "ck_jobs_type" CHECK("jobs"."type" IN ('scrape','enrich')),
	CONSTRAINT "ck_jobs_status" CHECK("jobs"."status" IN ('queued','running','done','failed','cancelled'))
);
--> statement-breakpoint
CREATE INDEX `idx_jobs_claim` ON `jobs` (`status`,`priority`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_jobs_scrape_active` ON `jobs` (`coverage_id`) WHERE "jobs"."type" = 'scrape' AND "jobs"."status" IN ('queued','running');--> statement-breakpoint
CREATE TABLE `places` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`place_id` text NOT NULL,
	`cid` text,
	`title` text NOT NULL,
	`category_raw` text,
	`address` text,
	`borough_raw` text,
	`region_code` text,
	`regency_code` text,
	`region_match` text DEFAULT 'unmatched' NOT NULL,
	`latitude` real,
	`longitude` real,
	`phone` text,
	`website_raw` text,
	`website_type` text DEFAULT 'none' NOT NULL,
	`review_count` integer DEFAULT 0 NOT NULL,
	`review_rating` real,
	`last_review_at` integer,
	`has_thumbnail` integer DEFAULT 0 NOT NULL,
	`has_hours` integer DEFAULT 0 NOT NULL,
	`has_about` integer DEFAULT 0 NOT NULL,
	`raw_json` text,
	`first_seen_at` integer DEFAULT (cast(strftime('%s','now') as integer)) NOT NULL,
	`last_fetched_at` integer DEFAULT (cast(strftime('%s','now') as integer)) NOT NULL,
	FOREIGN KEY (`region_code`) REFERENCES `regions`(`code`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`regency_code`) REFERENCES `regions`(`code`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "ck_places_region_match" CHECK("places"."region_match" IN ('matched','unmatched','review')),
	CONSTRAINT "ck_places_website_type" CHECK("places"."website_type" IN ('none','website','instagram','facebook','tiktok','whatsapp','linkinbio','marketplace','other'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `places_place_id_unique` ON `places` (`place_id`);--> statement-breakpoint
CREATE INDEX `idx_places_region` ON `places` (`region_code`);--> statement-breakpoint
CREATE INDEX `idx_places_regency` ON `places` (`regency_code`);--> statement-breakpoint
CREATE INDEX `idx_places_review` ON `places` (`review_count` DESC,`review_rating` DESC);--> statement-breakpoint
CREATE INDEX `idx_places_match` ON `places` (`region_match`) WHERE "places"."region_match" <> 'matched';--> statement-breakpoint
CREATE TABLE `regions` (
	`code` text PRIMARY KEY NOT NULL,
	`level` integer NOT NULL,
	`parent_code` text,
	`name` text NOT NULL,
	`name_norm` text NOT NULL,
	`kind` text,
	FOREIGN KEY (`parent_code`) REFERENCES `regions`(`code`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "ck_regions_level" CHECK("regions"."level" IN (1,2,3)),
	CONSTRAINT "ck_regions_kind" CHECK("regions"."kind" IS NULL OR "regions"."kind" IN ('kabupaten','kota'))
);
--> statement-breakpoint
CREATE INDEX `idx_regions_parent` ON `regions` (`parent_code`);--> statement-breakpoint
CREATE INDEX `idx_regions_level_norm` ON `regions` (`level`,`name_norm`);--> statement-breakpoint
CREATE TABLE `runners` (
	`id` text PRIMARY KEY NOT NULL,
	`token_hash` text NOT NULL,
	`version` text,
	`last_seen_at` integer,
	`created_at` integer DEFAULT (cast(strftime('%s','now') as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `scores` (
	`place_id` integer PRIMARY KEY NOT NULL,
	`score_version` integer NOT NULL,
	`computed_at` integer NOT NULL,
	`skor_online` integer NOT NULL,
	`skor_kontak` integer NOT NULL,
	`skor_profil` integer NOT NULL,
	`skor_reputasi` integer NOT NULL,
	`skor_total` integer NOT NULL,
	`tingkatan` text NOT NULL,
	`peluang` integer NOT NULL,
	`breakdown_json` text,
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "ck_scores_skor_total" CHECK("scores"."skor_total" BETWEEN 0 AND 100),
	CONSTRAINT "ck_scores_peluang" CHECK("scores"."peluang" BETWEEN 0 AND 100),
	CONSTRAINT "ck_scores_tingkatan" CHECK("scores"."tingkatan" IN ('belum_digital','pemula','berkembang','aktif','matang'))
);
--> statement-breakpoint
CREATE INDEX `idx_scores_peluang` ON `scores` (`peluang` DESC);--> statement-breakpoint
CREATE INDEX `idx_scores_tingkat` ON `scores` (`tingkatan`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`created_at` integer DEFAULT (cast(strftime('%s','now') as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_sessions_user` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`description` text,
	`updated_at` integer DEFAULT (cast(strftime('%s','now') as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `usage_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`kind` text NOT NULL,
	`amount` integer DEFAULT 1 NOT NULL,
	`period` text NOT NULL,
	`ref_job_id` integer,
	`created_at` integer DEFAULT (cast(strftime('%s','now') as integer)) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`ref_job_id`) REFERENCES `jobs`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "ck_usage_kind" CHECK("usage_log"."kind" IN ('data_request','export_rows'))
);
--> statement-breakpoint
CREATE INDEX `idx_usage_user_period` ON `usage_log` (`user_id`,`kind`,`period`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL COLLATE NOCASE,
	`google_sub` text NOT NULL,
	`name` text NOT NULL,
	`avatar_url` text,
	`purpose` text,
	`role` text DEFAULT 'user' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`quota_requests_monthly` integer,
	`quota_export_monthly` integer,
	`reviewed_by` integer,
	`reviewed_at` integer,
	`review_note` text,
	`created_at` integer DEFAULT (cast(strftime('%s','now') as integer)) NOT NULL,
	FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "ck_users_role" CHECK("users"."role" IN ('user','admin')),
	CONSTRAINT "ck_users_status" CHECK("users"."status" IN ('pending','approved','rejected','suspended'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_google_sub_unique` ON `users` (`google_sub`);--> statement-breakpoint
CREATE INDEX `idx_users_status` ON `users` (`status`);--> statement-breakpoint
INSERT INTO settings (`key`, `value`, `description`) VALUES
	('quota.data_request.monthly', '10', 'Permintaan data baru per akun per bulan (1 permintaan = 1 kategori di 1 kecamatan)'),
	('quota.data_request.concurrent', '2', 'Permintaan aktif bersamaan per akun'),
	('quota.global.jobs_daily', '50', 'Batas job scrape global per hari (nilai awal, belum diukur)'),
	('quota.export.monthly_rows', '500', 'Baris export per akun per bulan'),
	('stale_days.fast', '30', 'Masa basi kategori cepat berubah (hari)'),
	('stale_days.stable', '60', 'Masa basi kategori relatif stabil (hari)'),
	('stale_days.default', '30', 'Masa basi kategori lainnya (hari)'),
	('runner.offline_after_seconds', '90', 'Runner dianggap offline bila tidak ada heartbeat selama ini'),
	('job.lease_seconds', '900', 'Batas waktu satu job sebelum dikembalikan ke antrean'),
	('scraper.lang', 'id', 'Parameter -lang untuk scraper'),
	('scraper.depth', '1', 'Parameter -depth untuk scraper'),
	('score.version', '1', 'Versi bobot skor yang berlaku');--> statement-breakpoint
INSERT INTO categories (`slug`, `name`, `query_template`, `freshness_group`) VALUES
	('toko-kelontong', 'Toko kelontong', 'toko kelontong di {kecamatan}, {kabupaten}', 'stable'),
	('grosir', 'Grosir', 'grosir di {kecamatan}, {kabupaten}', 'stable'),
	('bengkel-motor', 'Bengkel motor', 'bengkel motor di {kecamatan}, {kabupaten}', 'stable'),
	('konveksi', 'Konveksi', 'konveksi di {kecamatan}, {kabupaten}', 'stable'),
	('warung-makan', 'Warung makan', 'warung makan di {kecamatan}, {kabupaten}', 'fast'),
	('restoran', 'Restoran', 'restoran di {kecamatan}, {kabupaten}', 'fast'),
	('kafe', 'Kafe', 'kafe di {kecamatan}, {kabupaten}', 'fast'),
	('salon', 'Salon', 'salon di {kecamatan}, {kabupaten}', 'fast');
