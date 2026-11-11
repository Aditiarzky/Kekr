import { useSearchParams } from 'react-router-dom';

export function LoginPage() {
  const [params] = useSearchParams();
  const failed = params.get('error') === 'login_failed';

  return (
    <main className="page">
      <header className="topbar"><span className="brand-mark">R</span><span>UMKM Digital Radar</span></header>
      <section className="login-panel">
        <p className="eyebrow">AKSES PENGGUNA</p>
        <h1>Masuk ke Radar UMKM</h1>
        <p className="intro">Gunakan akun Google untuk melanjutkan.</p>
        {failed && <div className="login-toast" role="alert">Login gagal. Silakan coba lagi.</div>}
        <a className="google-login" href="/api/auth/google">Masuk dengan Google</a>
      </section>
      <footer>Data usaha bersumber dari informasi yang tampil secara publik.</footer>
    </main>
  );
}
