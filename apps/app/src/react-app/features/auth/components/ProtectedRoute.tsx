import type { ReactNode } from "react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.js";

type ProtectedRouteProps = {
  children?: ReactNode;
  adminOnly?: boolean;
  profileRoute?: boolean;
};

export function ProtectedRoute({
  children,
  adminOnly = false,
  profileRoute = false,
}: ProtectedRouteProps) {
  const accountState = useAuth();
  const location = useLocation();

  if (accountState.isLoading) {
    return (
      <GatePage eyebrow="UMKM DIGITAL RADAR" title="Memuat akun">
        <p className="account-copy">Memeriksa status akun Anda…</p>
      </GatePage>
    );
  }

  if (accountState.isUnauthorized) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (accountState.loadError) {
    return (
      <GatePage eyebrow="UMKM DIGITAL RADAR" title="Status akun belum dapat dimuat">
        <p className="account-copy">Periksa koneksi lalu coba lagi.</p>
        <div className="account-actions">
          <button
            className="secondary-button"
            onClick={() => accountState.retryLoad()}
          >
            Coba lagi
          </button>
        </div>
      </GatePage>
    );
  }

  const account = accountState.account;
  if (!account) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (account.status === "rejected" || account.status === "suspended") {
    const isRejected = account.status === "rejected";
    return (
      <GatePage
        eyebrow="STATUS AKUN"
        title={
          isRejected
            ? "Permohonan akun belum disetujui"
            : "Akun sedang ditangguhkan"
        }
      >
        <p className="account-copy">
          {isRejected
            ? "Akun Anda belum dapat mengakses layanan. Jika Anda merasa ini keliru, hubungi administrator."
            : "Akses layanan untuk akun ini sedang ditangguhkan. Hubungi administrator untuk informasi lebih lanjut."}
        </p>
        <p className="account-email">{account.email}</p>
        <LogoutAction
          onLogout={() => accountState.logout()}
          isLoggingOut={accountState.isLoggingOut}
          error={accountState.logoutError}
        />
      </GatePage>
    );
  }

  if (account.status === "pending" && !profileRoute) {
    if (!account.purpose) return <Navigate to="/profile" replace />;

    return (
      <GatePage eyebrow="MENUNGGU PERSETUJUAN" title="Profil Anda sedang ditinjau">
        <p className="account-copy">
          Tujuan penggunaan sudah tersimpan. Administrator akan meninjau
          permohonan akun Anda.
        </p>
        <p className="account-email">{account.email}</p>
        <div className="account-extra-action">
          <Link className="text-link" to="/profile">
            Ubah tujuan penggunaan
          </Link>
        </div>
        <LogoutAction
          onLogout={() => accountState.logout()}
          isLoggingOut={accountState.isLoggingOut}
          error={accountState.logoutError}
        />
      </GatePage>
    );
  }

  if (adminOnly && account.role !== "admin") {
    return <Navigate to="/dash" replace />;
  }

  return children ?? <Outlet />;
}

function LogoutAction({
  onLogout,
  isLoggingOut,
  error,
}: {
  onLogout: () => void;
  isLoggingOut: boolean;
  error: unknown;
}) {
  return (
    <>
      <div className="account-actions">
        <button
          className="secondary-button"
          onClick={onLogout}
          disabled={isLoggingOut}
        >
          {isLoggingOut ? "Keluar…" : "Keluar"}
        </button>
      </div>
      {error != null && (
        <p className="form-error" role="alert">
          {error instanceof Error ? error.message : "Gagal keluar. Coba lagi."}
        </p>
      )}
    </>
  );
}

function GatePage({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="page">
      <header className="topbar">
        <span className="brand-mark">R</span>
        <span>UMKM Digital Radar</span>
      </header>
      <section className="account-panel">
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {children}
      </section>
      <footer>
        Data usaha bersumber dari informasi yang tampil secara publik.
      </footer>
    </main>
  );
}
