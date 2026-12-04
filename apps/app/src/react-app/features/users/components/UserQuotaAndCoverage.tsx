import type { UserItem } from "../types/users.js";
import { formatNumber } from "../utils/users-formatters.js";

function QuotaCard({
  title,
  used,
  userLimit,
  globalLimit,
}: {
  title: string;
  used: number;
  userLimit: number | null;
  globalLimit: number | null;
}) {
  const limit = userLimit ?? globalLimit;
  const percentUsed =
    limit === null
      ? null
      : limit === 0
        ? used === 0
          ? 0
          : 100
        : Math.round((used / limit) * 100);
  const progressValue =
    percentUsed === null ? null : Math.min(100, percentUsed);
  const isOverQuota = percentUsed !== null && percentUsed > 100;

  return (
    <article className="min-w-0 border border-radar-border p-3 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium text-radar-muted">{title}</p>
      </div>
      <p className="mt-2 text-lg font-semibold text-radar-ink">
        {formatNumber(used)}
        <span className="px-1 text-sm font-normal text-radar-muted">/</span>
        {limit === null ? "—" : formatNumber(limit)}
      </p>
      {percentUsed === null || progressValue === null ? (
        <p className="mt-2 text-xs text-radar-muted">
          Batas kuota belum tersedia.
        </p>
      ) : (
        <>
          <div
            role="progressbar"
            aria-label={`Pemakaian ${title.toLowerCase()}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressValue}
            aria-valuetext={`${percentUsed}% terpakai`}
            className="mt-2 h-2 overflow-hidden bg-radar-border/70"
          >
            <div
              className={`h-full transition-[width] ${
                isOverQuota
                  ? "bg-amber-500/70 dark:bg-amber-400/70"
                  : "bg-radar-primary"
              }`}
              style={{ width: `${progressValue}%` }}
            />
          </div>
          <p
            className={`mt-2 text-xs ${
              isOverQuota
                ? "font-medium text-amber-800 dark:text-amber-300"
                : "text-radar-muted"
            }`}
          >
            {percentUsed}% terpakai
          </p>
        </>
      )}
    </article>
  );
}

function CoverageCard({ user }: { user: UserItem }) {
  const { defaultRegionName, monitoredRegionsCount, watchedPlacesCount } =
    user.monitoringStats;
  const otherRegionsCount =
    defaultRegionName === null
      ? monitoredRegionsCount
      : Math.max(0, monitoredRegionsCount - 1);

  return (
    <article className="min-w-0 border border-radar-border p-3 sm:p-4">
      <p className="text-sm font-medium text-radar-muted">Cakupan data</p>
      <p className="mt-2 truncate text-sm font-semibold text-radar-ink">
        {defaultRegionName ?? "Wilayah belum dipilih"}
      </p>
      <p className="mt-1 text-xs text-radar-muted">
        {defaultRegionName
          ? otherRegionsCount > 0
            ? `+${formatNumber(otherRegionsCount)} wilayah lain`
            : "Tidak ada wilayah tambahan"
          : otherRegionsCount > 0
            ? `${formatNumber(otherRegionsCount)} wilayah dipantau`
            : "Belum ada wilayah dipantau"}
      </p>
      <p className="mt-1 text-xs text-radar-muted">
        {watchedPlacesCount > 0
          ? `${formatNumber(watchedPlacesCount)} tempat dipantau`
          : "Belum ada tempat dipantau"}
      </p>
    </article>
  );
}

export function UserQuotaAndCoverage({
  user,
  globalRequestLimit,
  globalExportLimit,
  settingsError,
}: {
  user: UserItem;
  globalRequestLimit: number | null;
  globalExportLimit: number | null;
  settingsError: boolean;
}) {
  return (
    <section aria-labelledby="quota-title">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h4 id="quota-title" className="text-sm font-semibold text-radar-ink">
          Kuota & cakupan data
        </h4>
        <p className="text-xs text-radar-muted">Pemakaian bulan berjalan</p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <QuotaCard
          title="Kuota request"
          used={user.quotaStats.requestsUsed}
          userLimit={user.quotaStats.requestsLimit}
          globalLimit={globalRequestLimit}
        />
        <QuotaCard
          title="Kuota export"
          used={user.quotaStats.exportsUsed}
          userLimit={user.quotaStats.exportsLimit}
          globalLimit={globalExportLimit}
        />
        <CoverageCard user={user} />
      </div>
      {settingsError && (
        <p className="mt-2 text-xs text-radar-muted">
          Batas global tidak dapat dimuat; pemakaian tetap ditampilkan.
        </p>
      )}
    </section>
  );
}
