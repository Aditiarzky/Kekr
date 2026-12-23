import type { DigitalTier, PlacesListResponse } from "../types/places.js";
import { TIERS } from "../utils/format.js";
import { subtleText } from "./Tag.js";

export function DigitalSummary({
  regionLabel,
  summary,
  tier,
  onTierChange,
}: {
  regionLabel: string;
  summary: PlacesListResponse["data"]["summary"];
  tier: DigitalTier | undefined;
  onTierChange: (tier: DigitalTier | undefined) => void;
}) {
  return (
    <section className="flex flex-col gap-3 border border-radar-border bg-radar-surface p-3 md:flex-row md:items-center md:gap-5" aria-label="Ringkasan kehadiran digital">
      <div className="shrink-0 md:border-r md:border-radar-border md:pr-5">
        <p className="text-2xl font-semibold leading-none tabular-nums text-radar-ink">{summary.average_score}%</p>
        <p className={`mt-1 text-xs ${subtleText}`}>rata-rata dari {summary.total} usaha</p>
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="sr-only">Kehadiran digital {regionLabel}</h2>
        <div className="flex h-1.5 gap-px bg-radar-soft" aria-hidden="true">
          {TIERS.map((item) => summary.tiers[item.value] > 0 && (
            <div key={item.value} className={item.bar} style={{ flexGrow: summary.tiers[item.value] }} />
          ))}
        </div>
        <div className="mt-2 grid grid-cols-2 gap-1 sm:grid-cols-4">
          {TIERS.map((item) => {
            const active = tier === item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                title={`Skor ${item.range}. Klik untuk menyaring.`}
                disabled={!active && summary.tiers[item.value] === 0}
                onClick={() => onTierChange(active ? undefined : item.value)}
                className={`flex min-h-11 items-center gap-2 border px-2 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-radar-primary disabled:opacity-50 lg:min-h-9 ${active ? "border-radar-primary bg-radar-soft" : "cursor-pointer border-transparent hover:bg-radar-soft disabled:cursor-default disabled:hover:bg-transparent"}`}
              >
                <span aria-hidden="true" className={`size-2.5 shrink-0 ${item.bar}`} />
                <span className="min-w-0 truncate text-radar-ink">{item.label}</span>
                <span className="font-semibold tabular-nums text-radar-ink">{summary.tiers[item.value]}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
