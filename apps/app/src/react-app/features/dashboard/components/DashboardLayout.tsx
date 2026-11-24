import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/context/AuthContext.js";
import { DashboardIcon } from "./DashboardIcon.js";

const navigationItems = [
  { label: "Ringkasan", active: true },
  { label: "Data usaha", active: false },
  { label: "Permintaan", active: false },
  { label: "Wilayah", active: false },
] as const;

export function DashboardLayout({
  children,
  pageTitle = "Ringkasan",
}: {
  children: ReactNode;
  pageTitle?: string;
}) {
  const { account, logout, isLoggingOut, logoutError } = useAuth();
  const name = account?.name || account?.email || "Pengguna";
  const roleLabel = account?.role === "admin" ? "Administrator" : "Pengguna";
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-screen bg-radar-canvas text-radar-ink">
      <header className="sticky top-0 z-30 border-b border-radar-border/80 bg-radar-surface/95 backdrop-blur">
        <div className="mx-auto grid min-h-18 max-w-360 grid-cols-[auto_1fr] items-center gap-x-4 px-4 sm:px-7 lg:grid-cols-[auto_1fr_auto] lg:px-10">
          <Link
            to="/"
            className="col-start-1 row-start-1 inline-flex min-w-0 items-center gap-3"
            aria-label="Radar UMKM, ringkasan"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl">
              <img src="/KekrIcon.svg" alt="" />
            </span>
            <span className="hidden min-w-0 sm:block">
              <span className="block truncate text-sm font-bold tracking-tight text-radar-primary">
                Radar UMKM
              </span>
              <span className="mt-0.5 block text-[10px] font-semibold tracking-[0.16em] text-radar-muted">
                DIGITAL INSIGHT
              </span>
            </span>
          </Link>

          <nav
            aria-label="Navigasi utama"
            className="col-span-2 row-start-2 flex min-w-0 items-center gap-1 overflow-x-auto pb-2 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:justify-center lg:pb-0"
          >
            {navigationItems.map((item) =>
              item.active ? (
                <Link
                  key={item.label}
                  to="/"
                  aria-current="page"
                  className="shrink-0 border-b-2 border-radar-primary px-3 py-3 text-sm font-semibold text-radar-primary"
                >
                  {item.label}
                </Link>
              ) : (
                <button
                  key={item.label}
                  type="button"
                  disabled
                  title={`${item.label} — segera hadir`}
                  className="shrink-0 border-b-2 border-transparent px-3 py-3 text-sm font-medium text-radar-muted/70"
                >
                  {item.label}
                </button>
              ),
            )}
          </nav>

          <div className="col-start-2 row-start-1 flex min-w-0 items-center justify-end gap-3 lg:col-start-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-radar-blue-soft text-xs font-semibold text-radar-primary sm:hidden">
              {initials}
            </span>
            <div className="hidden min-w-0 text-right sm:block">
              <p className="max-w-40 truncate text-sm font-semibold text-radar-ink">
                {name}
              </p>
              <p className="text-xs text-radar-muted">{roleLabel}</p>
            </div>
            <button
              type="button"
              onClick={() => logout()}
              disabled={isLoggingOut}
              aria-label={isLoggingOut ? "Sedang keluar" : "Keluar dari akun"}
              className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-radar-border bg-radar-surface px-3 text-sm font-medium text-radar-primary transition hover:border-radar-primary/20 hover:bg-radar-soft disabled:cursor-wait disabled:opacity-60"
            >
              <DashboardIcon name="logout" size={17} />
              <span className="hidden sm:inline">
                {isLoggingOut ? "Keluar…" : "Keluar"}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main
        aria-label={pageTitle}
        className="mx-auto w-full max-w-[1440px] px-4 pb-10 pt-6 sm:px-7 sm:pt-8 lg:px-10"
      >
        {logoutError && (
          <p
            className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
            role="alert"
          >
            {logoutError instanceof Error
              ? logoutError.message
              : "Gagal keluar. Silakan coba lagi."}
          </p>
        )}
        {children}
        <footer className="mt-8 border-t border-radar-border/80 pt-5 text-xs text-radar-muted">
          Data usaha bersumber dari informasi yang tampil secara publik.
        </footer>
      </main>
    </div>
  );
}
