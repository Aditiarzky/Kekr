import { adminSettingsBody } from "../../../../worker/services/admin.service";
import { api } from "../../../lib/api";
import type { AccountStatus } from "../../auth/types/auth.types";
import {
  AdminReviewPayload,
  AdminUserRolePayload,
  UserItem,
} from "../types/users";

type AdminUserApiItem = {
  id: number;
  email: string;
  name: string;
  avatar_url: string | null;
  role: "user" | "admin";
  status: AccountStatus;
  purpose: string | null;
  quota_requests_monthly: number | null;
  quota_export_monthly: number | null;
  reviewed_at: number | null;
  reviewed_by: number | null;
  review_note: string | null;
  created_at: number;
  updated_at: number;
  job_stats: {
    total_jobs: number;
    done_jobs: number;
    failed_jobs: number;
    active_jobs: number;
    total_results: number;
    last_job_at: number | null;
  };
  quota_stats: {
    requests_limit: number | null;
    requests_used: number;
    exports_limit: number | null;
    exports_used: number;
  };
  monitoring_stats: {
    monitored_regions_count: number;
    default_region_code: string | null;
    default_region_name: string | null;
    watched_places_count: number;
  };
};

type AdminUsersApiResponse = {
  data: {
    items: AdminUserApiItem[];
    next_cursor: string | null;
    has_next_page: boolean;
  };
};

function mapAdminUser(item: AdminUserApiItem): UserItem {
  return {
    id: item.id,
    email: item.email,
    name: item.name,
    avatarUrl: item.avatar_url,
    role: item.role,
    status: item.status,
    purpose: item.purpose,
    quotaRequestsMonthly: item.quota_requests_monthly,
    quotaExportMonthly: item.quota_export_monthly,
    reviewedAt: item.reviewed_at,
    reviewedBy: item.reviewed_by,
    reviewNote: item.review_note,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
    jobStats: {
      totalJobs: item.job_stats.total_jobs,
      doneJobs: item.job_stats.done_jobs,
      failedJobs: item.job_stats.failed_jobs,
      activeJobs: item.job_stats.active_jobs,
      totalResults: item.job_stats.total_results,
      lastJobAt: item.job_stats.last_job_at,
    },
    quotaStats: {
      requestsLimit: item.quota_stats.requests_limit,
      requestsUsed: item.quota_stats.requests_used,
      exportsLimit: item.quota_stats.exports_limit,
      exportsUsed: item.quota_stats.exports_used,
    },
    monitoringStats: {
      monitoredRegionsCount: item.monitoring_stats.monitored_regions_count,
      defaultRegionCode: item.monitoring_stats.default_region_code,
      defaultRegionName: item.monitoring_stats.default_region_name,
      watchedPlacesCount: item.monitoring_stats.watched_places_count,
    },
  };
}

// 1. GET List Users (otomatis menyusun ?status=...&limit=...&cursor=...)
export function fetchUsers(params?: {
  status?: "pending" | "approved" | "rejected" | "suspended";
  limit?: number;
  cursor?: string | null;
}) {
  return api
    .get<AdminUsersApiResponse>("/api/admin/users", params)
    .then((response) => ({
      data: {
        items: response.data.items.map(mapAdminUser),
        nextCursor: response.data.next_cursor,
        hasNextPage: response.data.has_next_page,
      },
    }));
}

// 2. PATCH Review User (Approve / Reject)
export function reviewUser(payload: AdminReviewPayload) {
  const { userId, decision, note } = payload;
  return api.patch(`/api/admin/users/${userId}/review`, { decision, note });
}

export function updateAdminUserRole(payload: AdminUserRolePayload) {
  return api.patch(`/api/admin/users/${payload.userId}/role`, {
    role: payload.role,
  });
}
