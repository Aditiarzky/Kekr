import { DashboardLayout } from "../features/dashboard/components/DashboardLayout.js";

export function HomePage() {
  return (
    <DashboardLayout pageTitle="Ringkasan">
      <main className="flex min-h-[60vh] items-center justify-center">
        <section
          aria-labelledby="dashboard-placeholder-title"
          className="w-full max-w-xl rounded-xl border border-dashed border-radar-border bg-radar-surface px-6 py-16 text-center sm:px-10"
        >
          <h1
            id="dashboard-placeholder-title"
            className="text-2xl font-semibold tracking-tight text-radar-ink sm:text-3xl"
          >
            Dashboard sedang disiapkan
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-radar-muted sm:text-base">
            Halaman ini akan diisi kembali dengan tampilan dashboard yang baru.
          </p>
        </section>
      </main>
    </DashboardLayout>
  );
}
