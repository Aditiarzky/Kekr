export type AccountStatus = "pending" | "approved" | "rejected" | "suspended";

export type AuthUser = {
  id: number;
  email: string;
  name: string;
  role: "user" | "admin";
  status: AccountStatus;
  avatar_url?: string;
  purpose: string | null;
};
