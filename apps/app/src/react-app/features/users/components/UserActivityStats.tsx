import type { UserItem } from "../types/users.js";
import {
  formatNumber,
  formatRelativeTime,
} from "../utils/users-formatters.js";

export function UserActivityStats({ user }: { user: UserItem }) {
  const metrics = [
    {
      label: "Total job",
      value: formatNumber(user.jobStats.totalJobs),
    },
    {
      label: "Selesai",
      value: formatNumber(user.jobStats.doneJobs),
      valueClassName: "text-radar-success",
    },
    {
      label: "Gagal",
      value: formatNumber(user.jobStats.failedJobs),
      valueClassName: "text-destructive",
    },
    {
      label: "Aktif",
      value: formatNumber(user.jobStats.activeJobs),
    },
    {
      label: "Total hasil",
      value: `${formatNumber(user.jobStats.totalResults)} data`,
      valueClassName: "text-base",
    },
    {
      label: "Terakhir aktif",
      value: formatRelativeTime(user.jobStats.lastJobAt),
      valueClassName: "text-base",
    },
  ];

  return (
    <section aria-labelledby="activity-title">
      <h4 id="activity-title" className="text-sm font-semibold text-radar-ink">
        Aktivitas job
      </h4>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
        {metrics.map((metric) => (
          <article
            key={metric.label}
            className="min-w-0 border border-radar-border/80 bg-radar-canvas/30 p-3"
          >
            <p className="text-xs leading-5 text-radar-muted">
              {metric.label}
            </p>
            <p
              className={`mt-1 break-words text-lg font-semibold leading-6 ${
                metric.valueClassName ?? "text-radar-ink"
              }`}
            >
              {metric.value}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
