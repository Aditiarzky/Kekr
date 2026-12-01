import { useRunnerStatus } from "../hooks/useRunnerStatus.js";
import { DashboardIcon } from "./DashboardIcon.js";

const dateTimeFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function RunnerStatusPanel() {
  const query = useRunnerStatus();

  return (
    <section
      id="runner-status"
      className="rounded-[26px] border border-radar-border bg-radar-surface p-5 shadow-[0_12px_36px_-28px_rgba(61,16,20,0.38)] dark:shadow-[0_12px_36px_-28px_rgba(0,0,0,0.8)] sm:p-6"
      aria-labelledby="runner-status-title"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="mb-3 flex size-10 items-center justify-center rounded-2xl bg-radar-blue-soft text-radar-primary">
            <DashboardIcon name="activity" />
          </div>
          <h2 id="runner-status-title" className="text-lg font-semibold text-radar-ink">
            Status runner
          </h2>
          <p className="mt-1 text-sm leading-6 text-radar-muted">
            Online jika heartbeat diterima dalam{" "}
            {query.data?.offline_after_seconds ?? 90} detik terakhir.
          </p>
        </div>
        <button
          className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-radar-border px-3 text-sm font-medium text-radar-primary transition hover:bg-radar-soft disabled:cursor-wait disabled:opacity-60"
          type="button"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
          aria-label="Perbarui status runner"
        >
          <DashboardIcon name="refresh" size={16} />
          <span className="hidden sm:inline">
            {query.isFetching ? "Memperbarui…" : "Perbarui"}
          </span>
        </button>
      </div>

      {query.isLoading && (
        <p className="mt-5 rounded-2xl bg-radar-canvas px-4 py-3 text-sm text-radar-muted" role="status">
          Memuat status runner…
        </p>
      )}
      {query.isError && (
        <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-200" role="alert">
          <p>{query.error.message || "Status runner gagal dimuat."}</p>
        </div>
      )}
      {query.data && query.data.runners.length === 0 && (
        <p className="mt-5 rounded-2xl bg-radar-canvas px-4 py-3 text-sm text-radar-muted">
          Belum ada runner yang terdaftar.
        </p>
      )}
      {query.data && query.data.runners.length > 0 && (
        <ul className="mt-5 divide-y divide-radar-border" aria-live="polite">
          {query.data.runners.map((runner) => (
            <li className="flex items-start gap-3 py-4 first:pt-0 last:pb-0" key={runner.id}>
              <span
                className={`mt-1.5 size-2.5 shrink-0 rounded-full ${
                  runner.status === "online" ? "bg-emerald-500" : "bg-radar-primary"
                }`}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <strong className="truncate text-sm font-semibold text-radar-ink">{runner.id}</strong>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                      runner.status === "online"
                        ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                        : "bg-radar-soft text-radar-primary"
                    }`}
                  >
                    {runner.status === "online" ? "Online" : "Offline"}
                  </span>
                  {runner.version && (
                    <span className="text-xs text-radar-muted">v{runner.version}</span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-5 text-radar-muted">
                  {runner.last_seen_at === null
                    ? "Belum pernah mengirim heartbeat"
                    : `Heartbeat terakhir ${dateTimeFormat.format(new Date(runner.last_seen_at * 1000))}`}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
