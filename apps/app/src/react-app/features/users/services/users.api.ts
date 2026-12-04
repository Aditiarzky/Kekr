import { adminSettingsBody } from "../../../../worker/services/admin.service";
import { api, PaginatedApiResponse } from "../../../lib/api";
import {
  AdminReviewPayload,
  AdminUserRolePayload,
  UsersResponse,
} from "../types/users";

// 1. GET List Users (otomatis menyusun ?status=...&limit=...&cursor=...)
export function fetchUsers(params?: {
  status?: "pending" | "approved" | "rejected" | "suspended";
  limit?: number;
  cursor?: string | null;
}) {
  return api.get<PaginatedApiResponse<UsersResponse>>(
    "/api/admin/users",
    params,
  );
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
