import { AuthUser } from "../../../features/auth/types/auth.types";

export type UserItem = AuthUser & {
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
  reviewerId: number;
  note: string | null;
};
