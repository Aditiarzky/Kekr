import type { ReactNode } from "react";
import {
  TbBuildingStore,
  TbClipboardList,
  TbInfoCircle,
  TbLayoutDashboard,
  TbMap2,
  TbSettingsAutomation,
  TbUsers,
} from "react-icons/tb";
import type { IconType } from "react-icons";
import { Link, useLocation } from "react-router-dom";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "../../../components/ui/sidebar.js";
import { TooltipProvider } from "../../../components/ui/tooltip.js";
import { useAuth } from "../../auth/context/AuthContext.js";
import { NotificationPopover } from "./NotificationPopover.js";
import { SearchPopover } from "./SearchPopover.js";
import { ThemeToggle } from "./ThemeToggle.js";
import { UserMenu, type UserInfo } from "./UserMenu.js";

/* -------------------------------------------------------------------------- */
/*  Navigasi                                                                  */
/* -------------------------------------------------------------------------- */

type NavItem = {
  label: string;
  /** Path route tujuan. Status aktif ditentukan dari URL, bukan flag manual. */
  to: string;
  icon: IconType;
  /** true = hanya aktif pada path dashboard persis, bukan turunannya. */
  end?: boolean;
  /** true = hanya ditampilkan untuk pengguna admin. */
  adminOnly?: boolean;
};

const NAV_ITEMS: readonly NavItem[] = [
  { label: "Ringkasan", to: "/dash", icon: TbLayoutDashboard, end: true },
  { label: "Data usaha", to: "/dash/businesses", icon: TbBuildingStore },
  { label: "Permintaan", to: "/dash/requests", icon: TbClipboardList },
  { label: "Wilayah", to: "/dash/regions", icon: TbMap2 },
  // admin menu
  { label: "Users", to: "/dash/users", icon: TbUsers, adminOnly: true },
  {
    label: "Pengaturan",
    to: "/dash/settings",
    icon: TbSettingsAutomation,
    adminOnly: true,
  },
];

function isPathActive(pathname: string, item: NavItem) {
  if (item.end) return pathname === item.to;
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}

/** Satu sumber kebenaran untuk sidebar, bottom nav, pencarian, dan judul halaman. */
function useNavigation(isAdmin: boolean) {
  const { pathname } = useLocation();
  const items = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin).map(
    (item) => ({
      ...item,
      active: isPathActive(pathname, item),
    }),
  );
  const activeIndex = items.findIndex((item) => item.active);
  return { items, activeIndex, current: items[activeIndex] };
}

type ResolvedNavItem = ReturnType<typeof useNavigation>["items"][number];

function BrandMark() {
  return (
    <span className="flex size-8 items-center justify-center border border-radar-border bg-white inset-shadow-sm p-1">
      <img src="/KekrIcon.svg" alt="" className="size-full object-contain" />
    </span>
  );
}

function MobileBottomNav({
  items,
  activeIndex,
}: {
  items: ResolvedNavItem[];
  activeIndex: number;
}) {
  const count = items.length;

  return (
    <nav
      aria-label="Navigasi utama"
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 border border-radar-border bg-radar-surface/90 shadow-lg shadow-black/5 backdrop-blur-xl md:hidden"
    >
      <ul
        className="relative grid p-1"
        style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
      >
        <li
          aria-hidden
          className={`pointer-events-none absolute inset-y-1 left-1 bg-radar-soft transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none ${
            activeIndex < 0 ? "opacity-0" : "opacity-100"
          }`}
          style={{
            width: `calc((100% - 0.5rem) / ${count})`,
            transform: `translateX(${Math.max(activeIndex, 0) * 100}%)`,
          }}
        />

        {items.map((item) => {
          const Icon = item.icon;
          return (
            <li key={item.to} className="relative">
              <Link
                to={item.to}
                aria-current={item.active ? "page" : undefined}
                className="flex h-14 w-full flex-col items-center justify-center gap-1 outline-none transition-transform duration-150 focus-visible:ring-2 focus-visible:ring-radar-primary/40 active:scale-95 motion-reduce:transition-none"
              >
                <Icon
                  className={`size-5 transition-colors duration-200 ${
                    item.active ? "text-radar-primary" : "text-radar-ink"
                  }`}
                />
                <span
                  className={`text-[11px] leading-none transition-colors duration-200 ${
                    item.active
                      ? "font-semibold text-radar-primary"
                      : "font-medium text-radar-ink"
                  }`}
                >
                  {item.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/* -------------------------------------------------------------------------- */
/*  Layout                                                                    */
/* -------------------------------------------------------------------------- */

export function DashboardLayout({
  children,
  pageTitle,
}: {
  children: ReactNode;
  pageTitle?: string;
}) {
  const { account, logout, isLoggingOut, logoutError } = useAuth();
  const { items, activeIndex, current } = useNavigation(
    account?.role === "admin",
  );

  const title = pageTitle ?? current?.label ?? "Ringkasan";
  const name = account?.name || account?.email || "Pengguna";
  const user: UserInfo = {
    name,
    roleLabel: account?.role === "admin" ? "Administrator" : "Pengguna",
    avatarUrl: account?.avatar_url,
    initials: name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0))
      .join("")
      .toUpperCase(),
  };

  return (
    <TooltipProvider>
      <SidebarProvider>
        {/* Sidebar hanya untuk desktop. Di mobile diganti bottom navigation. */}
        <Sidebar
          collapsible="icon"
          className="**:data-[slot=sidebar-inner]:border-radar-border **:data-[slot=sidebar-inner]:bg-radar-surface **:data-[slot=sidebar-inner]:text-radar-ink"
        >
          <SidebarHeader className="h-16 justify-center">
            <Link
              to="/dash"
              aria-label="Kekr, ke beranda"
              className="relative block size-8 outline-none focus-visible:ring-2 focus-visible:ring-radar-primary/40"
            >
              <BrandMark />

              <span className="pointer-events-none absolute top-1/2 left-10.5 flex -translate-y-1/2 flex-col whitespace-nowrap leading-tight transition-opacity duration-200 group-data-[collapsible=icon]:opacity-0">
                <span className="text-sm font-bold tracking-tight text-radar-primary">
                  Kekr
                </span>
                <span className="text-xs font-medium text-radar-muted">
                  Digital Insight
                </span>
              </span>
            </Link>
          </SidebarHeader>

          <SidebarContent>
            <SidebarGroup>
              <SidebarMenu className="gap-1">
                {items
                  .filter((item) => !item.adminOnly)
                  .map((item) => {
                    const Icon = item.icon;
                    return (
                      <SidebarMenuItem key={item.to}>
                        <SidebarMenuButton
                          render={<Link to={item.to} />}
                          isActive={item.active}
                          tooltip={item.label}
                          className="relative h-10 rounded-none text-radar-ink hover:bg-radar-soft/60 data-[active=true]:bg-radar-soft data-[active=true]:font-semibold data-[active=true]:text-radar-primary data-[active=true]:before:absolute data-[active=true]:before:inset-y-0 data-[active=true]:before:left-0 data-[active=true]:before:w-0.75 data-[active=true]:before:bg-radar-primary"
                        >
                          <Icon />
                          <span>{item.label}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                {/* Admin group label hanya muncul jika user admin. */}
                {user.roleLabel === "Administrator" && (
                  <>
                    <SidebarGroupLabel className="px-2.5 text-xs font-semibold text-radar-muted">
                      Admin
                    </SidebarGroupLabel>
                    <SidebarMenu className="gap-1">
                      {items
                        .filter((item) => item.adminOnly)
                        .map((item) => {
                          const Icon = item.icon;
                          return (
                            <SidebarMenuItem key={item.to}>
                              <SidebarMenuButton
                                render={<Link to={item.to} />}
                                isActive={item.active}
                                tooltip={item.label}
                                className="relative h-10 rounded-none text-radar-ink hover:bg-radar-soft/60 data-[active=true]:bg-radar-soft data-[active=true]:font-semibold data-[active=true]:text-radar-primary data-[active=true]:before:absolute data-[active=true]:before:inset-y-0 data-[active=true]:before:left-0 data-[active=true]:before:w-0.75 data-[active=true]:before:bg-radar-primary"
                              >
                                <Icon />
                                <span>{item.label}</span>
                              </SidebarMenuButton>
                            </SidebarMenuItem>
                          );
                        })}
                    </SidebarMenu>
                  </>
                )}
              </SidebarMenu>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>

        <SidebarInset className="min-h-svh min-w-0 bg-background">
          <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-radar-border/60 bg-radar-surface/90 px-3 backdrop-blur-xl md:h-16 md:gap-3 md:px-4">
            {/* Kiri: trigger + breadcrumb (desktop) / logo + judul (mobile) */}
            <div className="flex min-w-0 items-center gap-2.5">
              <SidebarTrigger
                aria-label="Buka atau tutup navigasi"
                className="-ml-1 hidden rounded-none text-radar-ink md:inline-flex"
              />
              <Link
                to="/dash"
                aria-label="Kekr, ke beranda"
                className="outline-none focus-visible:ring-2 focus-visible:ring-radar-primary/40 md:hidden"
              >
                <BrandMark />
              </Link>

              <div className="flex min-w-0 items-center gap-2 text-sm">
                <h1 className="truncate font-semibold text-radar-primary text-base md:text-xl">
                  {title}
                </h1>
              </div>
            </div>

            {/* Kanan: aksi cepat */}
            <div className="flex shrink-0 items-center gap-0.5 md:gap-1.5">
              <SearchPopover
                quickLinks={items.map(({ label, to, icon }) => ({
                  label,
                  to,
                  icon,
                }))}
              />
              <NotificationPopover />
              <ThemeToggle />
              <span
                aria-hidden
                className="mx-1 hidden h-6 w-px bg-radar-border sm:block md:mx-1.5"
              />
              <UserMenu
                user={user}
                onLogout={() => logout()}
                isLoggingOut={isLoggingOut}
              />
            </div>
          </header>

          <main
            aria-label={title}
            className="mx-auto w-full max-w-360 flex-1 p-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] md:p-6"
          >
            {logoutError && (
              <p
                role="alert"
                className="mb-5 border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-200"
              >
                {logoutError instanceof Error
                  ? logoutError.message
                  : "Gagal keluar. Silakan coba lagi."}
              </p>
            )}

            {children}
          </main>

          <footer className="border-t p-4 border-radar-border/70 bg-radar-surface/50">
            <div className="mx-auto flex w-full max-w-360 flex-col gap-4 pt-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] text-xs text-radar-muted sm:flex-row sm:items-center sm:justify-between md:px-6 md:py-5">
              <div className="flex items-start gap-3">
                <TbInfoCircle
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-radar-primary/75"
                />
                <div className="space-y-1">
                  <p className="font-semibold text-radar-ink">Tentang data</p>
                  <p>
                    Data usaha ditampilkan berdasarkan informasi yang tersedia
                    secara publik.
                  </p>
                </div>
              </div>
              <p className="border-t border-radar-border/60 pt-3 sm:border-0 sm:pt-0 sm:text-right">
                &copy; {new Date().getFullYear()} Kekr
                <span aria-hidden="true" className="px-1.5">
                  ·
                </span>
                Digital Insight
              </p>
            </div>
          </footer>
        </SidebarInset>

        <MobileBottomNav items={items} activeIndex={activeIndex} />
      </SidebarProvider>
    </TooltipProvider>
  );
}
