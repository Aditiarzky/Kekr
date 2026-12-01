import type { FormEvent, ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { AuthApiError } from "../features/auth/services/auth.api.js";
import { useAuth } from "../features/auth/context/AuthContext.js";

export function AccountPage() {
  const state = useAuth();
  const navigate = useNavigate();
  const account = state.account;

  if (!account) {
    throw new Error("AccountPage memerlukan akun yang sudah diautentikasi.");
  }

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
              onClick={() => navigate("/dash")}
            >
              Lihat dashboard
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
