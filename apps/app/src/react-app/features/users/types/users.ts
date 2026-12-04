import { AuthUser } from "../../../features/auth/types/auth.types";

export type UserItem = Omit<AuthUser, "avatar_url"> & {
  avatarUrl: string | null;
  quotaRequestsMonthly: number | null;
  quotaExportMonthly: number | null;
  reviewedBy: number | null;
  reviewedAt: number | null;
  reviewNote: string | null;
  createdAt: number;
  updatedAt: number;
  jobStats: {
    totalJobs: number;
    doneJobs: number;
    failedJobs: number;
    activeJobs: number;
    totalResults: number;
    lastJobAt: number | null;
  };
  quotaStats: {
    requestsLimit: number | null;
    requestsUsed: number;
    exportsLimit: number | null;
    exportsUsed: number;
  };
  monitoringStats: {
    monitoredRegionsCount: number;
    defaultRegionCode: string | null;
    defaultRegionName: string | null;
    watchedPlacesCount: number;
  };
};

export type UsersResponse = UserItem;

export type AdminReviewPayload = {
  userId: number;
  decision: "approved" | "rejected" | "suspended";
  note: string | null;
};

export type AdminUserRolePayload = {
  userId: number;
  role: "user" | "admin";
};
