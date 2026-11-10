import { useQuery } from '@tanstack/react-query';

type Health = { status: string; service: string };

export function HomePage() {
  const health = useQuery({
    queryKey: ['api-health'],
    queryFn: async () => {
      const response = await fetch('/api/health');
      if (!response.ok) throw new Error('API belum dapat dihubungi');
      return response.json() as Promise<Health>;
    },
    retry: 1
  });

  return (
    <main className="page">
      <header className="topbar"><span className="brand-mark">R</span><span>UMKM Digital Radar</span></header>
      <section className="hero">
        <p className="eyebrow">RADAR USAHA LOKAL</p>
        <h1>Temukan peluang digital UMKM di sekitar Anda.</h1>
        <p className="intro">Jelajahi data usaha publik dan pahami kehadiran digitalnya. Dasbor wilayah, kategori, dan analisis akan tersedia di sini.</p>
        <div className="status-card">
          <span className={`status-dot ${health.isSuccess ? 'online' : ''}`} />
          <span>{health.isLoading ? 'Menghubungkan ke API…' : health.isSuccess ? 'API aktif' : 'API belum tersedia'}</span>
          {health.isError && <span className="status-note">Pastikan Worker dan konfigurasi Turso sudah siap.</span>}
        </div>
      </section>
      <footer>Data usaha bersumber dari informasi yang tampil secara publik.</footer>
    </main>
  );
}
