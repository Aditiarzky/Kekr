import { DashboardIcon } from "../features/dashboard/components/DashboardIcon.js";
import { DashboardLayout } from "../features/dashboard/components/DashboardLayout.js";

const summaryMetrics = [
  {
    label: "Usaha terindeks",
    detail: "Jumlah profil usaha yang tersedia",
    icon: "store",
  },
  {
    label: "Wilayah tercakup",
    detail: "Wilayah yang memiliki data usaha",
    icon: "map",
  },
  {
    label: "Memiliki website",
    detail: "Usaha dengan tautan website tercatat",
    icon: "activity",
  },
  {
    label: "Peluang digital",
    detail: "Profil yang dapat ditingkatkan",
    icon: "requests",
  },
] as const;

export function HomePage() {
  return (
    <DashboardLayout pageTitle="Ringkasan">
      <div className="space-y-6 sm:space-y-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-radar-secondary">
              Analitik
            </p>
            <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-tight text-radar-primary sm:text-4xl">
              Ringkasan data
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-radar-muted sm:text-base">
              Pantau cakupan usaha lokal dan temukan gambaran kehadiran digital
              di wilayah Anda.
            </p>
          </div>
          <span className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-radar-border bg-radar-surface px-3 text-sm text-radar-muted">
            <DashboardIcon name="activity" size={16} />
            Analitik akan tersedia saat data terindeks
          </span>
        </div>

        <section aria-label="Metrik ringkasan" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {summaryMetrics.map((metric) => (
            <article
              key={metric.label}
              className="rounded-xl border border-radar-border bg-radar-surface p-5 shadow-[0_8px_24px_-24px_rgba(61,16,20,0.5)] dark:shadow-[0_8px_24px_-24px_rgba(0,0,0,0.8)]"
            >
              <div className="flex items-start justify-between gap-3">
                <p className="text-sm font-medium text-radar-muted">
                  {metric.label}
                </p>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-radar-blue-soft text-radar-primary">
                  <DashboardIcon name={metric.icon} size={18} />
                </span>
              </div>
              <p className="mt-5 text-3xl font-semibold tracking-tight text-radar-primary">
                <span aria-label="Belum tersedia">—</span>
              </p>
              <p className="mt-1 text-xs leading-5 text-radar-muted">
                {metric.detail}
              </p>
            </article>
          ))}
        </section>

        <div className="grid gap-5 xl:grid-cols-12">
          <section
            aria-labelledby="coverage-title"
            className="rounded-xl border border-radar-border bg-radar-surface p-5 sm:p-6 xl:col-span-8"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2
                  id="coverage-title"
                  className="text-lg font-semibold text-radar-ink"
                >
                  Sebaran usaha
                </h2>
                <p className="mt-1 text-sm text-radar-muted">
                  Cakupan data usaha berdasarkan wilayah.
                </p>
              </div>
              <span className="rounded-full bg-radar-soft px-3 py-1 text-xs font-medium text-radar-primary">
                Peta wilayah
              </span>
            </div>
            <div className="mt-5 flex min-h-64 flex-col items-center justify-center rounded-lg border border-dashed border-radar-border bg-radar-canvas/60 px-5 py-10 text-center">
              <span className="flex size-12 items-center justify-center rounded-xl bg-radar-blue-soft text-radar-primary">
                <DashboardIcon name="map" size={23} />
              </span>
              <p className="mt-4 text-sm font-semibold text-radar-ink">
                Belum ada data wilayah
              </p>
              <p className="mt-1 max-w-md text-sm leading-6 text-radar-muted">
                Visualisasi sebaran akan muncul setelah data usaha tersedia dan
                terhubung dengan wilayahnya.
              </p>
            </div>
          </section>

          <section
            aria-labelledby="digital-presence-title"
            className="rounded-xl border border-radar-border bg-radar-surface p-5 sm:p-6 xl:col-span-4"
          >
            <h2
              id="digital-presence-title"
              className="text-lg font-semibold text-radar-ink"
            >
              Kehadiran digital
            </h2>
            <p className="mt-1 text-sm text-radar-muted">
              Ringkasan kanal digital usaha.
            </p>
            <div className="mt-5 flex min-h-64 flex-col items-center justify-center rounded-lg border border-dashed border-radar-border bg-radar-canvas/60 px-5 py-8 text-center">
              <span className="flex size-12 items-center justify-center rounded-xl bg-radar-soft text-radar-primary">
                <DashboardIcon name="activity" size={22} />
              </span>
              <p className="mt-4 text-sm font-semibold text-radar-ink">
                Analitik belum tersedia
              </p>
              <p className="mt-1 text-sm leading-6 text-radar-muted">
                Data website dan kanal digital akan dirangkum di sini.
              </p>
            </div>
          </section>
        </div>

        <section
          aria-labelledby="recent-businesses-title"
          className="overflow-hidden rounded-xl border border-radar-border bg-radar-surface"
        >
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-radar-border px-5 py-4 sm:px-6">
            <div>
              <h2
                id="recent-businesses-title"
                className="text-lg font-semibold text-radar-ink"
              >
                Data usaha terbaru
              </h2>
              <p className="mt-1 text-sm text-radar-muted">
                Profil usaha yang baru masuk ke indeks.
              </p>
            </div>
            <span className="text-xs font-medium text-radar-muted">
              Menunggu data tersedia
            </span>
          </div>
          <div className="flex min-h-36 flex-col items-center justify-center px-5 py-8 text-center">
            <p className="text-sm font-medium text-radar-ink">
              Belum ada usaha untuk ditampilkan
            </p>
            <p className="mt-1 max-w-lg text-sm leading-6 text-radar-muted">
              Daftar ini akan terisi setelah tersedia data usaha yang sudah
              terindeks.
            </p>
          </div>
        </section>
      </div>
    </DashboardLayout>
  );
}
