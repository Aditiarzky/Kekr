import { TbStar, TbTrash } from "react-icons/tb";
import { Button } from "../../../components/ui/button.js";
import type { MonitoredRegion } from "../services/regions.api.js";
import type { useMonitoredRegions } from "../hooks/useMonitoredRegions.js";

export function MonitoredRegionsSection({
  state,
  items,
  activeRegionCode,
  onSelect,
  onRemoveSelection,
}: {
  state: ReturnType<typeof useMonitoredRegions>;
  items: MonitoredRegion[];
  activeRegionCode: string;
  onSelect: (region: MonitoredRegion) => void;
  onRemoveSelection: (code: string) => void;
}) {
  return (
    <section className="border border-radar-border bg-radar-surface" aria-labelledby="monitored-list-title">
      <div className="flex min-h-11 items-center justify-between border-b border-radar-border px-4 py-3">
        <h2 id="monitored-list-title" className="text-sm font-semibold text-radar-ink">
          Wilayah saya
        </h2>
        <span className="text-xs tabular-nums text-radar-muted">
          {items.length}/{state.max}
        </span>
      </div>

      {state.query.isLoading && (
        <p className="p-4 text-sm text-radar-muted" role="status">Memuat wilayah…</p>
      )}
      {state.query.isError && (
        <p className="p-4 text-sm text-red-800 dark:text-red-200" role="alert">
          Wilayah gagal dimuat.{" "}
          <button type="button" className="min-h-11 underline" onClick={() => void state.query.refetch()}>
            Coba lagi
          </button>
        </p>
      )}
      {!state.query.isLoading && items.length === 0 && (
        <p className="p-4 text-sm text-radar-muted">Belum ada wilayah pantauan.</p>
      )}

      <ul className="divide-y divide-radar-border">
        {items.map((item) => (
          <li
            key={item.code}
            className={`p-3 transition-colors ${
              activeRegionCode === item.code ? "bg-radar-soft" : "hover:bg-radar-canvas"
            }`}
          >
            <button
              type="button"
              className="min-h-11 w-full text-left outline-none focus-visible:ring-2 focus-visible:ring-radar-primary/40"
              onClick={() => onSelect(item)}
            >
              <p className="text-sm font-semibold text-radar-ink">{item.name}</p>
              <p className="mt-0.5 text-xs text-radar-muted">
                {item.code} · {item.kind ?? "Kabupaten/kota"}
                {item.is_default ? " · Default" : ""}
              </p>
            </button>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {!item.is_default ? (
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="min-h-11 tracking-normal normal-case"
                  disabled={state.setDefault.isPending}
                  onClick={() => state.setDefault.mutate(item.code)}
                >
                  <TbStar aria-hidden="true" />
                  Jadikan default
                </Button>
              ) : (
                <span />
              )}
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="min-h-11 tracking-normal normal-case text-red-700 dark:text-red-300"
                disabled={state.remove.isPending}
                onClick={() => {
                  if (window.confirm(`Hapus ${item.name} dari wilayah pantauan?`)) {
                    state.remove.mutate(item.code, {
                      onSuccess: () => onRemoveSelection(item.code),
                    });
                  }
                }}
              >
                <TbTrash aria-hidden="true" />
                Hapus
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
