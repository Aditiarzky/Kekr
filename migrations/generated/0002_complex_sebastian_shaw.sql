CREATE TABLE `user_monitored_regions` (
	`user_id` integer NOT NULL,
	`region_code` text NOT NULL,
	`is_default` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`user_id`, `region_code`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`region_code`) REFERENCES `regions`(`code`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "ck_user_monitored_regions_is_default" CHECK("user_monitored_regions"."is_default" IN (0,1))
);
--> statement-breakpoint
CREATE INDEX `idx_user_monitored_regions_region` ON `user_monitored_regions` (`region_code`,`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_user_monitored_regions_default` ON `user_monitored_regions` (`user_id`) WHERE "user_monitored_regions"."is_default" = 1;--> statement-breakpoint
CREATE TABLE `user_place_watches` (
	`user_id` integer NOT NULL,
	`place_id` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	PRIMARY KEY(`user_id`, `place_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_user_place_watches_place` ON `user_place_watches` (`place_id`,`user_id`);--> statement-breakpoint
DROP INDEX "categories_slug_unique";--> statement-breakpoint
DROP INDEX "uq_coverage_category_region";--> statement-breakpoint
DROP INDEX "idx_coverage_regency";--> statement-breakpoint
DROP INDEX "idx_coverage_places_place";--> statement-breakpoint
DROP INDEX "idx_job_watchers_user";--> statement-breakpoint
DROP INDEX "idx_jobs_claim";--> statement-breakpoint
DROP INDEX "idx_jobs_user_stats";--> statement-breakpoint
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
DROP INDEX "idx_users_created_id";--> statement-breakpoint
ALTER TABLE `users` ALTER COLUMN "updated_at" TO "updated_at" integer NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `categories_slug_unique` ON `categories` (`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_coverage_category_region` ON `coverage` (`category_id`,`region_code`);--> statement-breakpoint
CREATE INDEX `idx_coverage_regency` ON `coverage` (`regency_code`,`category_id`);--> statement-breakpoint
CREATE INDEX `idx_coverage_places_place` ON `coverage_places` (`place_id`);--> statement-breakpoint
CREATE INDEX `idx_job_watchers_user` ON `job_watchers` (`user_id`);--> statement-breakpoint
CREATE INDEX `idx_jobs_claim` ON `jobs` (`status`,`priority`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_jobs_user_stats` ON `jobs` (`requested_by`,`status`,`type`,`result_count`,`created_at`);--> statement-breakpoint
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
CREATE INDEX `idx_users_created_id` ON `users` (`created_at`,`id`);