import {
  startTransition,
  useEffect,
  useRef,
  useState,
  ViewTransition,
} from "react";
import { DashboardLayout } from "../features/dashboard/components/DashboardLayout.js";
import { useAuth } from "../features/auth/context/AuthContext.js";
import { useSettingsList } from "../features/settings/hooks/useSettings.js";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "../components/ui/sheet.js";
import { UserDetailPanel } from "../features/users/components/UserDetailPanel.js";
import { UsersListPanel } from "../features/users/components/UsersListPanel.js";
import { useUsersList } from "../features/users/hooks/useUsers.js";
import type { UsersFilter } from "../features/users/hooks/usersQueryOptions.js";
import { useIsMobile } from "../hooks/use-mobile.js";

function getGlobalLimit(
  settings: { key: string; value: string | number }[],
  key: string,
  isLoading: boolean,
  isError: boolean,
) {
  if (isLoading || isError) return null;
  const value = settings.find((setting) => setting.key === key)?.value;
  if (value === undefined) return null;

  const limit = Number(value);
  return Number.isFinite(limit) ? limit : null;
}

export function UsersPage() {
  const { account } = useAuth();
  const isMobile = useIsMobile();
  const [status, setStatus] = useState<UsersFilter>("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const {
    users,
    hasNextPage,
    fetchNextPage,
    isLoading,
    isFetchingNextPage,
    isError,
    error,
    refetch,
  } = useUsersList({ status });
  const {
    settings,
    isError: settingsError,
    isLoading: settingsLoading,
  } = useSettingsList();

  const selectedUser = users.find((user) => user.id === selectedId) ?? null;

  useEffect(() => {
    if (users.length === 0) {
      if (selectedId !== null) {
        startTransition(() => setSelectedId(null));
      }
      return;
    }
    if (!users.some((user) => user.id === selectedId)) {
      startTransition(() => setSelectedId(users[0].id));
    }
  }, [users, selectedId]);

  useEffect(() => {
    if (!isMobile) setMobileSheetOpen(false);
  }, [isMobile]);

  useEffect(() => {
    const root = listRef.current;
    const sentinel = sentinelRef.current;
    if (!root || !sentinel || !hasNextPage || isFetchingNextPage) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) void fetchNextPage();
      },
      { root, rootMargin: "120px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  const globalRequestLimit = getGlobalLimit(
    settings,
    "quota.data_request.monthly",
    settingsLoading,
    settingsError,
  );
  const globalExportLimit = getGlobalLimit(
    settings,
    "quota.export.monthly_rows",
    settingsLoading,
    settingsError,
  );

  const userDetailProps = {
    user: selectedUser,
    currentAccountId: account?.id,
    globalRequestLimit,
    globalExportLimit,
    settingsError,
    isLoading,
  };

  return (
    <DashboardLayout pageTitle="Pengguna">
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(19rem,0.85fr)_minmax(0,1.6fr)]">
        <UsersListPanel
          users={users}
          selectedId={selectedId}
          status={status}
          listRef={listRef}
          sentinelRef={sentinelRef}
          hasNextPage={hasNextPage}
          isLoading={isLoading}
          isFetchingNextPage={isFetchingNextPage}
          isError={isError}
          error={error}
          onStatusChange={(nextStatus) => {
            setStatus(nextStatus);
            startTransition(() => setSelectedId(null));
            setMobileSheetOpen(false);
          }}
          onSelect={(userId) => {
            startTransition(() => {
              setSelectedId(userId);
              if (isMobile) setMobileSheetOpen(true);
            });
          }}
          onFetchNextPage={() => void fetchNextPage()}
          onRetry={() => void refetch()}
        />

        {!isMobile && (
          <ViewTransition
            default="users-detail-update"
            update="users-detail-update"
          >
            <UserDetailPanel {...userDetailProps} />
          </ViewTransition>
        )}
      </div>
      {isMobile && (
        <Sheet open={mobileSheetOpen} onOpenChange={setMobileSheetOpen}>
          <SheetContent
            side="bottom"
            className="max-h-[92dvh] overflow-y-auto border-radar-border p-0 pb-[env(safe-area-inset-bottom)]"
          >
            <SheetHeader className="sr-only">
              <SheetTitle>Detail pengguna</SheetTitle>
              <SheetDescription>
                Informasi dan tindakan untuk akun yang dipilih.
              </SheetDescription>
            </SheetHeader>
            <UserDetailPanel {...userDetailProps} presentation="sheet" />
          </SheetContent>
        </Sheet>
      )}
    </DashboardLayout>
  );
}
