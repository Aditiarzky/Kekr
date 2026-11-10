import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const runners = sqliteTable('runners', {
  id: text('id').primaryKey(),
  tokenHash: text('token_hash').notNull(),
  version: text('version'),
  lastSeenAt: integer('last_seen_at'),
  createdAt: integer('created_at').notNull()
});

export const jobs = sqliteTable('jobs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  type: text('type').notNull(),
  coverageId: integer('coverage_id'),
  payloadJson: text('payload_json').notNull().default('{}'),
  status: text('status').notNull().default('queued'),
  priority: integer('priority').notNull().default(0),
  attempts: integer('attempts').notNull().default(0),
  maxAttempts: integer('max_attempts').notNull().default(3),
  runnerId: text('runner_id').references(() => runners.id),
  leaseExpiresAt: integer('lease_expires_at'),
  error: text('error'),
  resultCount: integer('result_count'),
  createdAt: integer('created_at').notNull(),
  startedAt: integer('started_at'),
  finishedAt: integer('finished_at')
});
