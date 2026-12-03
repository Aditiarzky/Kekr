import { AuthUser } from "../../../features/auth/types/auth.types";

export type UserItem = AuthUser & {
  quotaRequestsMonthly: number;
  quotaExportMonthly: number;
  reviewedBy?: number;
  reviewedAt?: number;
  reviewNote?: string;
  createdAt: number;
  updatedAt: number;
};

export type UsersResponse = UserItem;

export type AdminReviewPayload = {
  userId: number;
  decision: "approved" | "rejected" | "suspended";
  reviewerId: number;
  note: string | null;
};
