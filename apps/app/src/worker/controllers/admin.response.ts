import type { getAdminUsers } from "../services/admin.service.js";

export type AdminUserRecord = Awaited<ReturnType<typeof getAdminUsers>>["items"][number];

export function serializeAdminUser(user: AdminUserRecord) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatar_url: user.avatarUrl,
    role: user.role,
    status: user.status,
    purpose: user.purpose,
    quota_requests_monthly: user.quotaRequestsMonthly,
    quota_export_monthly: user.quotaExportMonthly,
    reviewed_at: user.reviewedAt,
    reviewed_by: user.reviewedBy,
    review_note: user.reviewNote,
    updated_at: user.updatedAt,
    created_at: user.createdAt,
    job_stats: {
      total_jobs: user.jobStats.totalJobs,
      done_jobs: user.jobStats.doneJobs,
      failed_jobs: user.jobStats.failedJobs,
      active_jobs: user.jobStats.activeJobs,
      total_results: user.jobStats.totalResults,
      last_job_at: user.jobStats.lastJobAt,
    },
    quota_stats: {
      requests_limit: user.quotaStats.requestsLimit,
      requests_used: user.quotaStats.requestsUsed,
      exports_limit: user.quotaStats.exportsLimit,
      exports_used: user.quotaStats.exportsUsed,
    },
    monitoring_stats: {
      monitored_regions_count: user.monitoringStats.monitoredRegionsCount,
      default_region_code: user.monitoringStats.defaultRegionCode,
      default_region_name: user.monitoringStats.defaultRegionName,
      watched_places_count: user.monitoringStats.watchedPlacesCount,
    },
  };
}

export function serializeAdminUsersPage(result: Awaited<ReturnType<typeof getAdminUsers>>) {
  return {
    items: result.items.map(serializeAdminUser),
    next_cursor: result.nextCursor,
    has_next_page: result.hasNextPage,
  };
}

export function serializeAdminReview(user: {
  id: number;
  email: string;
  name: string;
  avatarUrl: string | null;
  role: string;
  status: string;
  purpose: string | null;
  reviewedAt: number | null;
  reviewedBy: number | null;
  reviewNote: string | null;
  createdAt: number;
}) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatar_url: user.avatarUrl,
    role: user.role,
    status: user.status,
    purpose: user.purpose,
    reviewed_at: user.reviewedAt,
    reviewed_by: user.reviewedBy,
    review_note: user.reviewNote,
    created_at: user.createdAt,
  };
}
