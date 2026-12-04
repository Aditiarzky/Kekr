import type { UserItem } from "../types/users.js";

export const USER_STATUS_LABELS: Record<UserItem["status"], string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  suspended: "Suspended",
};

const USER_STATUS_STYLES: Record<UserItem["status"], string> = {
  pending:
    "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  approved: "border-radar-success/30 bg-radar-success/10 text-radar-success",
  rejected: "border-destructive/30 bg-destructive/10 text-destructive",
  suspended:
    "border-slate-500/30 bg-slate-500/10 text-slate-700 dark:text-slate-300",
};

export function UserStatusBadge({ status }: { status: UserItem["status"] }) {
  return (
    <span
      className={`inline-flex w-fit items-center border px-2 py-0.5 text-xs font-medium ${USER_STATUS_STYLES[status]}`}
    >
      {USER_STATUS_LABELS[status]}
    </span>
  );
}
