import { useRunnerStatus } from "../controllers/useRunnerStatus.js";

const dateTimeFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function RunnerStatusPanel() {
  const query = useRunnerStatus();

  return (
    <section className="runner-status-panel" aria-labelledby="runner-status-title">
      <div className="runner-status-heading">
        <div>
          <h2 id="runner-status-title">Status runner</h2>
          <p>
            Runner online jika heartbeat diterima dalam{" "}
            {query.data?.offline_after_seconds ?? 90} detik terakhir.
          </p>
        </div>
        <button
          className="secondary-button"
          type="button"
          onClick={() => query.refetch()}
          disabled={query.isFetching}
        >
          {query.isFetching ? "Memperbarui…" : "Perbarui"}
        </button>
      </div>

      {query.isLoading && (
        <p className="runner-status-message" role="status">
          Memuat status runner…
        </p>
      )}
      {query.isError && (
        <div className="runner-status-message" role="alert">
          <p>{query.error.message || "Status runner gagal dimuat."}</p>
        </div>
      )}
      {query.data && query.data.runners.length === 0 && (
        <p className="runner-status-message">
          Belum ada runner yang terdaftar.
        </p>
      )}
      {query.data && query.data.runners.length > 0 && (
        <ul className="runner-status-list" aria-live="polite">
          {query.data.runners.map((runner) => (
            <li className="runner-status-item" key={runner.id}>
              <span
                className={`runner-status-indicator ${runner.status}`}
                aria-hidden="true"
              />
              <div className="runner-status-details">
                <strong>{runner.id}</strong>
                <span className={`runner-status-label ${runner.status}`}>
                  {runner.status === "online" ? "Online" : "Offline"}
                  {runner.version ? ` · v${runner.version}` : ""}
                </span>
                <span className="runner-status-last-seen">
                  {runner.last_seen_at === null
                    ? "Belum pernah mengirim heartbeat"
                    : `Heartbeat terakhir ${dateTimeFormat.format(new Date(runner.last_seen_at * 1000))}`}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
