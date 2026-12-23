import type {
  CoverageState,
  CoverageStatus,
} from "../hooks/useCoverageState.js";
import { formatDate } from "../utils/format.js";
import { CoverageMessages } from "./DataRequestPanel.js";
import { AppCombobox } from "../../../components/app-combobox.js";
import { AppField } from "../../../components/app-field.js";
import {
  AppSelect,
  type SelectOption as Option,
} from "../../../components/app-select.js";
import { Button } from "../../../components/ui/button.js";
import { subtleText } from "./Tag.js";

const STATUS_DOTS: Record<CoverageStatus, string> = {
  unknown: "bg-radar-border",
  none: "bg-radar-muted",
  fresh: "bg-radar-success",
  stale: "bg-amber-500",
  queued: "bg-radar-secondary",
  running: "bg-radar-secondary animate-pulse motion-reduce:animate-none",
  failed: "bg-red-600",
};

const STATUS_LABELS: Record<CoverageStatus, string> = {
  unknown: "Memeriksa data…",
  none: "Belum ada data",
  fresh: "Data segar",
  stale: "Data perlu diperbarui",
  queued: "Menunggu antrean",
  running: "Sedang dikumpulkan",
  failed: "Pengumpulan gagal",
};

export function PlaceScopeBar({
  regencies,
  districts,
  categories,
  regencyCode,
  districtCode,
  categoryId,
  coverage,
  showMessages,
  onRegencyChange,
  onDistrictChange,
  onCategoryChange,
}: {
  regencies: Option[];
  districts: Option[];
  categories: Option[];
  regencyCode: string;
  districtCode: string;
  categoryId: number | undefined;
  coverage: CoverageState;
  showMessages: boolean;
  onRegencyChange: (value: string) => void;
  onDistrictChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
}) {
  const { status, request } = coverage;
  const canRefresh =
    status === "none" || status === "stale" || status === "failed";

  return (
    <section aria-label="Wilayah dan kategori">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end sm:gap-3">
        <AppField label="Kabupaten/kota" className="sm:w-56">
          <AppSelect
            aria-label="Kabupaten/kota"
            placeholder="Pilih kabupaten/kota"
            value={regencyCode}
            options={regencies}
            onChange={onRegencyChange}
          />
        </AppField>
        <AppField label="Kecamatan" className="sm:w-56">
          <AppSelect
            aria-label="Kecamatan"
            value={districtCode}
            options={[{ value: "", label: "Semua kecamatan" }, ...districts]}
            disabled={!regencyCode}
            onChange={onDistrictChange}
          />
        </AppField>
        <AppField label="Kategori" className="col-span-2 sm:w-56">
          <AppCombobox
            aria-label="Kategori"
            placeholder="Cari kategori"
            value={
              categories.find((item) => item.value === String(categoryId)) ??
              null
            }
            options={categories}
            onChange={(option) => onCategoryChange(option?.value ?? "")}
          />
        </AppField>
        {categoryId && regencyCode && (
          <>
            <span
              className={`col-span-2 flex min-h-9 items-center gap-2 text-xs ${subtleText} sm:ml-auto`}
              role="status"
            >
              <span
                aria-hidden="true"
                className={`size-2 ${STATUS_DOTS[status]}`}
              />
              <span>
                <span className="font-medium text-radar-ink">
                  {STATUS_LABELS[status]}
                </span>
                {coverage.updatedAt && ` · ${formatDate(coverage.updatedAt)}`}
              </span>
            </span>
            {status !== "fresh" && (
              <Button
                type="button"
                variant="outline"
                className="col-span-2 bg-card max-lg:min-h-11"
                disabled={!canRefresh || request.isPending}
                title={
                  canRefresh ? `Memakai ${coverage.cost} kuota` : undefined
                }
                onClick={coverage.send}
              >
                {request.isPending
                  ? "Mengirim…"
                  : status === "queued" || status === "running"
                    ? "Sedang diproses"
                    : `Perbarui data${coverage.cost > 1 ? ` (${coverage.cost} kuota)` : ""}`}
              </Button>
            )}
          </>
        )}
      </div>
      {coverage.isError && (
        <p className="mt-2 text-xs text-red-800 dark:text-red-200" role="alert">
          Status coverage gagal dimuat.
        </p>
      )}
      {showMessages && <CoverageMessages coverage={coverage} />}
    </section>
  );
}
