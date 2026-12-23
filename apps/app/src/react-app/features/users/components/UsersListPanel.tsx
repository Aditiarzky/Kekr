import { TbRefresh, TbUsers } from "react-icons/tb";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "../../../components/ui/avatar.js";
import { Button } from "../../../components/ui/button.js";
import { Skeleton } from "../../../components/ui/skeleton.js";
import type { UsersFilter } from "../hooks/usersQueryOptions.js";
import type { UserItem } from "../types/users.js";
import {
  formatRelativeTime,
  getInitials,
} from "../utils/users-formatters.js";
import { UserStatusBadge } from "./UserStatusBadge.js";

const USER_FILTERS: { label: string; value: UsersFilter }[] = [
  { label: "Semua", value: "all" },
  { label: "Pending", value: "pending" },
  { label: "Approved", value: "approved" },
  { label: "Suspended", value: "suspended" },
];

function UserListSkeleton() {
  return (
    <div className="space-y-2 p-2" aria-label="Memuat pengguna">
      {Array.from({ length: 5 }, (_, index) => (
        <div
          key={index}
          className="flex items-center gap-3 border border-radar-border p-3"
        >
          <Skeleton className="size-10 rounded-none" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

type UsersListPanelProps = {
  users: UserItem[];
  selectedId: number | null;
  status: UsersFilter;
  listRef: React.RefObject<HTMLDivElement | null>;
  sentinelRef: React.RefObject<HTMLDivElement | null>;
  hasNextPage: boolean;
  isLoading: boolean;
  isFetchingNextPage: boolean;
  isError: boolean;
  error: Error | null;
  onStatusChange: (status: UsersFilter) => void;
  onSelect: (userId: number) => void;
  onFetchNextPage: () => void;
  onRetry: () => void;
};

export function UsersListPanel({
  users,
  selectedId,
  status,
  listRef,
  sentinelRef,
  hasNextPage,
  isLoading,
  isFetchingNextPage,
  isError,
  error,
  onStatusChange,
  onSelect,
  onFetchNextPage,
  onRetry,
}: UsersListPanelProps) {
  return (
    <section aria-label="Daftar pengguna" className="min-w-0">
      <div
        role="group"
        aria-label="Filter status pengguna"
        className="mb-3 flex gap-1 overflow-x-auto border-b border-radar-border"
      >
        {USER_FILTERS.map((filter) => (
          <button
            key={filter.value}
            type="button"
            aria-pressed={status === filter.value}
            onClick={() => onStatusChange(filter.value)}
            className={`shrink-0 border-b-2 px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-radar-secondary ${
              status === filter.value
                ? "border-radar-primary text-radar-primary"
                : "border-transparent text-radar-muted hover:text-radar-ink"
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden border border-radar-border bg-radar-surface">
        <div
          ref={listRef}
          className="max-h-[min(70vh,48rem)] min-h-72 overflow-y-auto"
        >
          {isLoading ? (
            <UserListSkeleton />
          ) : isError && users.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-5 py-8 text-center">
              <p className="text-sm font-semibold text-radar-ink">
                Daftar pengguna gagal dimuat
              </p>
              <p className="mt-1 max-w-xs text-sm text-radar-muted">
                {error instanceof Error
                  ? error.message
                  : "Terjadi kesalahan saat mengambil data."}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={onRetry}
              >
                <TbRefresh aria-hidden="true" />
                Coba lagi
              </Button>
            </div>
          ) : users.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center px-5 py-8 text-center">
              <span className="flex size-11 items-center justify-center border border-radar-border bg-radar-soft text-radar-primary">
                <TbUsers aria-hidden="true" className="size-5" />
              </span>
              <p className="mt-3 text-sm font-semibold text-radar-ink">
                Belum ada pengguna
              </p>
              <p className="mt-1 text-sm text-radar-muted">
                Tidak ada akun dengan status ini.
              </p>
            </div>
          ) : (
            <div>
              {users.map((user) => {
                const selected = user.id === selectedId;
                return (
                  <button
                    key={user.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onSelect(user.id)}
                    className={`flex w-full items-start gap-3 border-b border-l-2 border-radar-border p-3 text-left transition-colors last:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-radar-secondary ${
                      selected
                        ? "border-l-radar-primary bg-radar-soft/80"
                        : "border-l-transparent hover:bg-radar-canvas/70"
                    }`}
                  >
                    <Avatar className="mt-0.5 size-10 shrink-0">
                      <AvatarImage src={user.avatarUrl ?? undefined} alt="" />
                      <AvatarFallback className="bg-radar-blue-soft text-xs font-semibold text-radar-primary">
                        {getInitials(user.name)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-semibold text-radar-ink">
                          {user.name}
                        </span>
                        <UserStatusBadge status={user.status} />
                      </span>
                      <span className="mt-1 block truncate text-xs text-radar-muted">
                        {user.purpose || user.email}
                      </span>
                    </span>
                    <span className="shrink-0 pt-1 text-[11px] text-radar-muted">
                      {formatRelativeTime(user.createdAt)}
                    </span>
                  </button>
                );
              })}

              <div ref={sentinelRef} aria-hidden="true" className="h-1" />
              {isFetchingNextPage && (
                <div className="flex items-center justify-center gap-2 py-4 text-xs text-radar-muted">
                  <span className="size-4 animate-spin border-2 border-radar-border border-t-radar-primary" />
                  Memuat pengguna berikutnya…
                </div>
              )}
              {hasNextPage && !isFetchingNextPage && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full"
                  onClick={onFetchNextPage}
                >
                  Muat lebih banyak
                </Button>
              )}
              {isError && users.length > 0 && (
                <p role="alert" className="px-3 py-2 text-xs text-destructive">
                  Gagal memuat halaman selanjutnya. Silakan coba lagi.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
