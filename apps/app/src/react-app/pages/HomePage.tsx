import { useDatabaseHealth } from '../features/dashboard/hooks/useDatabaseHealth.js';
import { RunnerStatusPanel } from '../features/dashboard/components/RunnerStatusPanel.js';
import { useAuth } from '../features/auth/context/AuthContext.js';

export function HomePage() {
  const health = useDatabaseHealth();
  const { account } = useAuth();
  const connected = health.data?.status === 'ok';

  return (
    <main className="page">
      <header className="topbar"><span className="brand-mark">R</span><span>UMKM Digital Radar</span></header>
      <section className="hero">
        <p className="eyebrow">
          {account?.role === 'admin' ? 'DASHBOARD ADMIN' : 'DASHBOARD PENGGUNA'}
        </p>
        <h1>Temukan peluang digital UMKM di sekitar Anda.</h1>
        {account && <p className="account-greeting">Halo, {account.name}</p>}
        <p className="intro">Jelajahi data usaha publik dan pahami kehadiran digitalnya. Dasbor wilayah, kategori, dan analisis akan tersedia di sini.</p>
        <div className="status-card">
          <span className={`status-dot ${connected ? 'online' : ''}`} />
          <span>
            {health.isLoading ? 'Menghubungkan ke database…' : connected ? 'Database terhubung' : 'Database belum terhubung'}
          </span>
          {health.isError && <span className="status-note">Status: {health.error.message}. Periksa konfigurasi database Worker.</span>}
        </div>
        <RunnerStatusPanel />
      </section>
      <footer>Data usaha bersumber dari informasi yang tampil secara publik.</footer>
    </main>
  );
}
