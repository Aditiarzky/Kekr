export type AccountStatus = "pending" | "approved" | "rejected" | "suspended";

export type AuthUser = {
  id: number;
  email: string;
  name: string;
  role: "user" | "admin";
  status: AccountStatus;
  purpose: string | null;
};
