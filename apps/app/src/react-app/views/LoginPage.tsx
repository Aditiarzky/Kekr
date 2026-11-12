import { useLoginController } from "../controllers/useLoginController.js";

export function LoginPage() {
  const login = useLoginController();

  return (
    <main className="page">
      <header className="topbar">
        <span className="brand-mark">R</span>
        <span>UMKM Digital Radar</span>
      </header>
      <section className="login-panel">
        <p className="eyebrow">AKSES PENGGUNA</p>
        <h1>Masuk ke Radar UMKM</h1>
        <p className="intro">Gunakan akun Google untuk melanjutkan.</p>
        {login.hasLoginError && (
          <div className="login-toast" role="alert">
            Login gagal. Silakan coba lagi.
          </div>
        )}
        <a className="google-login" href={login.googleLoginHref}>
          Masuk dengan Google
        </a>
      </section>
      <footer>
        Data usaha bersumber dari informasi yang tampil secara publik.
      </footer>
    </main>
  );
}
