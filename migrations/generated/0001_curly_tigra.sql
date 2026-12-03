DROP INDEX "categories_slug_unique";--> statement-breakpoint
DROP INDEX "uq_coverage_category_region";--> statement-breakpoint
DROP INDEX "idx_coverage_regency";--> statement-breakpoint
DROP INDEX "idx_coverage_places_place";--> statement-breakpoint
DROP INDEX "idx_job_watchers_user";--> statement-breakpoint
DROP INDEX "idx_jobs_claim";--> statement-breakpoint
DROP INDEX "uq_jobs_scrape_active";--> statement-breakpoint
DROP INDEX "places_place_id_unique";--> statement-breakpoint
DROP INDEX "idx_places_region";--> statement-breakpoint
DROP INDEX "idx_places_regency";--> statement-breakpoint
DROP INDEX "idx_places_review";--> statement-breakpoint
DROP INDEX "idx_places_match";--> statement-breakpoint
DROP INDEX "idx_regions_parent";--> statement-breakpoint
DROP INDEX "idx_regions_level_norm";--> statement-breakpoint
DROP INDEX "idx_scores_peluang";--> statement-breakpoint
DROP INDEX "idx_scores_tingkat";--> statement-breakpoint
DROP INDEX "idx_sessions_user";--> statement-breakpoint
DROP INDEX "idx_usage_user_period";--> statement-breakpoint
DROP INDEX "users_email_unique";--> statement-breakpoint
DROP INDEX "users_google_sub_unique";--> statement-breakpoint
DROP INDEX "idx_users_status";--> statement-breakpoint
ALTER TABLE `coverage` ALTER COLUMN "created_at" TO "created_at" integer NOT NULL DEFAULT (unixepoch());--> statement-breakpoint
CREATE UNIQUE INDEX `categories_slug_unique` ON `categories` (`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_coverage_category_region` ON `coverage` (`category_id`,`region_code`);--> statement-breakpoint
CREATE INDEX `idx_coverage_regency` ON `coverage` (`regency_code`,`category_id`);--> statement-breakpoint
CREATE INDEX `idx_coverage_places_place` ON `coverage_places` (`place_id`);--> statement-breakpoint
CREATE INDEX `idx_job_watchers_user` ON `job_watchers` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_jobs_claim` ON `jobs` (`status`,`priority`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_jobs_scrape_active` ON `jobs` (`coverage_id`) WHERE "jobs"."type" = 'scrape' AND "jobs"."status" IN ('queued','running');--> statement-breakpoint
CREATE UNIQUE INDEX `places_place_id_unique` ON `places` (`place_id`);--> statement-breakpoint
CREATE INDEX `idx_places_region` ON `places` (`region_code`);--> statement-breakpoint
CREATE INDEX `idx_places_regency` ON `places` (`regency_code`);--> statement-breakpoint
CREATE INDEX `idx_places_review` ON `places` (`review_count`,`review_rating`);--> statement-breakpoint
CREATE INDEX `idx_places_match` ON `places` (`region_match`) WHERE "places"."region_match" <> 'matched';--> statement-breakpoint
CREATE INDEX `idx_regions_parent` ON `regions` (`parent_code`);--> statement-breakpoint
CREATE INDEX `idx_regions_level_norm` ON `regions` (`level`,`name_norm`);--> statement-breakpoint
CREATE INDEX `idx_scores_peluang` ON `scores` (`peluang`);--> statement-breakpoint
CREATE INDEX `idx_scores_tingkat` ON `scores` (`tingkatan`);--> statement-breakpoint
CREATE INDEX `idx_sessions_user` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_usage_user_period` ON `usage_log` (`user_id`,`kind`,`period`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_google_sub_unique` ON `users` (`google_sub`);--> statement-breakpoint
CREATE INDEX `idx_users_status` ON `users` (`status`);--> statement-breakpoint
ALTER TABLE `jobs` ALTER COLUMN "created_at" TO "created_at" integer NOT NULL DEFAULT (unixepoch());--> statement-breakpoint
ALTER TABLE `places` ALTER COLUMN "first_seen_at" TO "first_seen_at" integer NOT NULL DEFAULT (unixepoch());--> statement-breakpoint
ALTER TABLE `places` ALTER COLUMN "last_fetched_at" TO "last_fetched_at" integer NOT NULL DEFAULT (unixepoch());--> statement-breakpoint
ALTER TABLE `runners` ALTER COLUMN "created_at" TO "created_at" integer NOT NULL DEFAULT (unixepoch());--> statement-breakpoint
ALTER TABLE `sessions` ALTER COLUMN "created_at" TO "created_at" integer NOT NULL DEFAULT (unixepoch());--> statement-breakpoint
ALTER TABLE `settings` ALTER COLUMN "updated_at" TO "updated_at" integer NOT NULL DEFAULT (unixepoch());--> statement-breakpoint
ALTER TABLE `usage_log` ALTER COLUMN "created_at" TO "created_at" integer NOT NULL DEFAULT (unixepoch());--> statement-breakpoint
ALTER TABLE `users` ALTER COLUMN "created_at" TO "created_at" integer NOT NULL DEFAULT (unixepoch());--> statement-breakpoint
ALTER TABLE `users` ADD `updated_at` integer DEFAULT (unixepoch()) NOT NULL;