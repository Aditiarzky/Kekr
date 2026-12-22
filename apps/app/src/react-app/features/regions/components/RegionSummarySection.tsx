import type { MonitoredRegion } from "../services/regions.api.js";

export function RegionSummarySection({
  items,
  max,
}: {
  items: MonitoredRegion[];
  max: number;
}) {
  const defaultRegion = items.find((item) => item.is_default);

  return (
    <section className="grid grid-cols-2 border border-radar-border bg-radar-surface sm:grid-cols-4">
      <div className="border-b border-r border-radar-border p-3 sm:border-b-0">
        <p className="text-[10px] text-radar-muted">Wilayah aktif</p>
        <p className="mt-1 text-base font-semibold tabular-nums text-radar-ink">{items.length}</p>
      </div>
      <div className="border-b border-radar-border p-3 sm:border-b-0 sm:border-r sm:border-radar-border">
        <p className="text-[10px] text-radar-muted">Sisa slot</p>
        <p className="mt-1 text-base font-semibold tabular-nums text-radar-ink">
          {Math.max(0, max - items.length)}
        </p>
      </div>
      <div className="border-r border-radar-border p-3">
        <p className="text-[10px] text-radar-muted">Wilayah default</p>
        <p className="mt-1 truncate text-sm font-semibold text-radar-ink">
          {defaultRegion?.name ?? "Belum ada"}
        </p>
      </div>
      <div className="p-3">
        <p className="text-[10px] text-radar-muted">Batas wilayah</p>
        <p className="mt-1 text-sm font-semibold tabular-nums text-radar-ink">
          {max} kabupaten/kota
        </p>
      </div>
    </section>
  );
}
