import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "../../../components/ui/avatar.js";
import { Skeleton } from "../../../components/ui/skeleton.js";
import type { UserItem } from "../types/users.js";
import { formatDateTime, getInitials } from "../utils/users-formatters.js";
import { UserActivityStats } from "./UserActivityStats.js";
import { UserQuotaAndCoverage } from "./UserQuotaAndCoverage.js";
import { UserReviewSection } from "./UserReviewSection.js";
import { UserRoleControl } from "./UserRoleControl.js";
import { UserStatusBadge } from "./UserStatusBadge.js";

export function UserDetailPanel({
  user,
  currentAccountId,
  globalRequestLimit,
  globalExportLimit,
  settingsError,
  isLoading,
  presentation = "inline",
}: {
  user: UserItem | null;
  currentAccountId: number | undefined;
  globalRequestLimit: number | null;
  globalExportLimit: number | null;
  settingsError: boolean;
  isLoading: boolean;
  presentation?: "inline" | "sheet";
}) {
  if (!user) {
    return (
      <section
        aria-label="Detail pengguna"
        className={`flex min-h-72 items-center justify-center bg-radar-surface p-4 ${
          presentation === "inline" ? "border border-radar-border" : "border-0"
        }`}
      >
        {isLoading ? (
          <div className="w-full max-w-xl space-y-3">
            <Skeleton className="h-12 w-12 rounded-full" />
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : (
          <div className="text-center">
            <h3 className="text-sm font-semibold text-radar-ink">
              Pilih pengguna
            </h3>
            <p className="mt-1 text-sm text-radar-muted">
              Detail pengguna akan tampil di sini.
            </p>
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      aria-labelledby="user-detail-title"
      className={`min-w-0 bg-radar-surface ${
        presentation === "inline" ? "border border-radar-border" : "border-0"
      }`}
    >
      <div
        className={`flex bg-linear-to-r from-radar-blue-soft to-radar-blue-200 flex-wrap justify-between gap-4 border-b border-radar-border p-4 sm:p-5 ${
          presentation === "sheet" ? "pr-16" : ""
        }`}
      >
        <div className="flex min-w-0 gap-3">
          <Avatar size="lg" className="size-12 shrink-0">
            <AvatarImage src={user.avatarUrl ?? undefined} alt="" />
            <AvatarFallback className="bg-radar-blue-soft font-semibold text-radar-primary">
              {getInitials(user.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-4">
              <h3
                id="user-detail-title"
                className="truncate text-base font-semibold text-radar-ink"
              >
                {user.name}
              </h3>

              <UserStatusBadge status={user.status} />
            </div>
            <p className="truncate mt-2 text-sm text-radar-muted">
              {user.email}
            </p>
            <p className="truncate mt-1 text-xs text-radar">
              Bergabung {formatDateTime(user.createdAt)}
            </p>
          </div>
        </div>

        <UserRoleControl
          key={user.id}
          user={user}
          currentAccountId={currentAccountId}
        />
      </div>

      <div className="space-y-5 p-4 sm:p-5">
        <section aria-labelledby="purpose-title">
          <h4
            id="purpose-title"
            className="text-sm font-semibold text-radar-ink"
          >
            Tujuan penggunaan
          </h4>
          <p className="mt-2 border border-radar-border border-l-2 border-l-radar-secondary bg-radar-canvas/60 p-3 text-sm leading-6 text-radar-ink sm:p-4">
            {user.purpose ? user.purpose : "Pengguna belum mengisi tujuan."}
          </p>
        </section>

        <UserQuotaAndCoverage
          user={user}
          globalRequestLimit={globalRequestLimit}
          globalExportLimit={globalExportLimit}
          settingsError={settingsError}
        />
        <UserActivityStats user={user} />
        <UserReviewSection key={user.id} user={user} />
      </div>
    </section>
  );
}
