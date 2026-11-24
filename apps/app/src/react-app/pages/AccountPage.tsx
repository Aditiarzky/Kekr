import type { FormEvent, ReactNode } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { AuthApiError } from "../features/auth/services/auth.api.js";
import { useAuth } from "../features/auth/context/AuthContext.js";
import { HomePage } from "./HomePage.js";

type AccountPageProps = { forceProfile?: boolean };

export function AccountPage({ forceProfile = false }: AccountPageProps) {
  const accountState = useAuth();

  if (accountState.isLoading) {
    return (
      <AccountMessage
        title="Memuat akun"
        message="Memeriksa status akun Anda…"
      />
    );
  }
  if (accountState.isUnauthorized) return <Navigate to="/login" replace />;
  if (accountState.loadError) {
    return (
      <AccountMessage
        title="Status akun belum dapat dimuat"
        message="Periksa koneksi lalu coba lagi."
        action={
          <button
            className="secondary-button"
            onClick={() => accountState.retryLoad()}
          >
            Coba lagi
          </button>
        }
      />
    );
  }

  const account = accountState.account;
  if (!account) return <Navigate to="/login" replace />;
  if (account.status === "rejected") {
    return (
      <StatusPage
        eyebrow="STATUS AKUN"
        title="Permohonan akun belum disetujui"
        message="Akun Anda belum dapat mengakses layanan. Jika Anda merasa ini keliru, hubungi administrator."
        email={account.email}
        onLogout={accountState.logout}
        isLoggingOut={accountState.isLoggingOut}
        logoutError={accountState.logoutError}
      />
    );
  }
  if (account.status === "suspended") {
    return (
      <StatusPage
        eyebrow="STATUS AKUN"
        title="Akun sedang ditangguhkan"
        message="Akses layanan untuk akun ini sedang ditangguhkan. Hubungi administrator untuk informasi lebih lanjut."
        email={account.email}
        onLogout={accountState.logout}
        isLoggingOut={accountState.isLoggingOut}
        logoutError={accountState.logoutError}
      />
    );
  }
  if (
    forceProfile ||
    (account.status === "pending" &&
      account.role !== "admin" &&
      !account.purpose)
  ) {
    return <PurposeProfile state={accountState} />;
  }
  if (account.status === "pending") {
    return (
      <StatusPage
        eyebrow="MENUNGGU PERSETUJUAN"
        title="Profil Anda sedang ditinjau"
        message="Tujuan penggunaan sudah tersimpan. Administrator akan meninjau permohonan akun Anda."
        email={account.email}
        action={
          <Link className="text-link" to="/profile">
            Ubah tujuan penggunaan
          </Link>
        }
        onLogout={accountState.logout}
        isLoggingOut={accountState.isLoggingOut}
        logoutError={accountState.logoutError}
      />
    );
  }
  if (account.status === "approved") return <HomePage />;

  return (
    <AccountMessage
      title="Status akun tidak dikenali"
      message="Silakan hubungi administrator."
    />
  );
}

function PurposeProfile({ state }: { state: ReturnType<typeof useAuth> }) {
  const navigate = useNavigate();
  const account = state.account!;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    state.savePurpose(state.purpose.trim());
  }

  return (
    <AccountShell
      eyebrow="LENGKAPI PROFIL"
      title="Untuk apa Anda menggunakan Radar UMKM?"
    >
      <p className="account-copy">
        Informasi ini membantu administrator meninjau permohonan akun Anda.
      </p>
      <p className="account-email">{account.email}</p>
      <form className="purpose-form" onSubmit={submit}>
        <label htmlFor="purpose">Tujuan penggunaan</label>
        <textarea
          id="purpose"
          value={state.purpose}
          onChange={(event) => state.setPurpose(event.target.value)}
          minLength={1}
          maxLength={1000}
          required
          rows={5}
          placeholder="Ceritakan bagaimana Anda akan menggunakan data Radar UMKM."
        />
        <div className="field-meta">
          <span>Wajib diisi</span>
          <span>{state.purpose.length}/1.000</span>
        </div>
        {state.saveError && (
          <p className="form-error" role="alert">
            {errorMessage(state.saveError, "Tujuan penggunaan gagal disimpan.")}
          </p>
        )}
        {state.purposeSaved && (
          <p className="form-success" role="status">
            Tujuan penggunaan berhasil disimpan.
          </p>
        )}
        <div className="account-actions">
          <button
            className="primary-button"
            type="submit"
            disabled={!state.purpose.trim() || state.isSavingPurpose}
          >
            {state.isSavingPurpose ? "Menyimpan…" : "Simpan profil"}
          </button>
          {state.purposeSaved && (
            <button
              className="secondary-button"
              type="button"
              onClick={() => navigate("/")}
            >
              Lihat status akun
            </button>
          )}
          <button
            className="text-button"
            type="button"
            onClick={() => state.logout()}
            disabled={state.isLoggingOut}
          >
            {state.isLoggingOut ? "Keluar…" : "Keluar"}
          </button>
        </div>
        {state.logoutError != null && (
          <p className="form-error" role="alert">
            {errorMessage(state.logoutError, "Gagal keluar. Coba lagi.")}
          </p>
        )}
      </form>
    </AccountShell>
  );
}

function StatusPage({
  eyebrow,
  title,
  message,
  email,
  action,
  onLogout,
  isLoggingOut,
  logoutError,
}: {
  eyebrow: string;
  title: string;
  message: string;
  email: string;
  action?: ReactNode;
  onLogout: () => void;
  isLoggingOut: boolean;
  logoutError: unknown;
}) {
  return (
    <AccountShell eyebrow={eyebrow} title={title}>
      <p className="account-copy">{message}</p>
      <p className="account-email">{email}</p>
      {action && <div className="account-extra-action">{action}</div>}
      <div className="account-actions">
        <button
          className="secondary-button"
          onClick={onLogout}
          disabled={isLoggingOut}
        >
          {isLoggingOut ? "Keluar…" : "Keluar"}
        </button>
      </div>
      {logoutError != null && (
        <p className="form-error" role="alert">
          {errorMessage(logoutError, "Gagal keluar. Coba lagi.")}
        </p>
      )}
    </AccountShell>
  );
}

function AccountMessage({
  title,
  message,
  action,
}: {
  title: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <AccountShell eyebrow="UMKM DIGITAL RADAR" title={title}>
      <p className="account-copy">{message}</p>
      {action && <div className="account-actions">{action}</div>}
    </AccountShell>
  );
}

function AccountShell({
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

function errorMessage(error: unknown, fallback: string) {
  return error instanceof AuthApiError ? error.message : fallback;
}
