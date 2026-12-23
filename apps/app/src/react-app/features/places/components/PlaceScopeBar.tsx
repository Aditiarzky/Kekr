import type { CoverageState, CoverageStatus } from "../hooks/useCoverageState.js";
import { formatDate } from "../utils/format.js";
import { CoverageMessages } from "./DataRequestPanel.js";
import { controlClass, subtleText } from "./Tag.js";
import { Button } from "../../../components/ui/button.js";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxTrigger,
  ComboboxValue,
} from "../../../components/ui/combobox.js";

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

type Option = { value: string; label: string };

function Select({
  label, value, options, placeholder, disabled, wide, onChange,
}: {
  label: string;
  value: string;
  options: Option[];
  placeholder: string;
  disabled?: boolean;
  wide?: boolean;
  onChange: (value: string) => void;
}) {
  const selected = options.find((option) => option.value === value);
  return (
    <label className={`flex min-w-0 flex-col gap-1 text-xs font-medium text-radar-ink ${wide ? "col-span-2" : ""}`}>
      {label}
      <Combobox
        items={options}
        value={selected ? { ...selected } : null}
        onValueChange={(option: Option | null) => onChange(option?.value ?? "")}
        itemToStringLabel={(option: Option | null) => option?.label ?? placeholder}
        disabled={disabled}
      >
        <ComboboxTrigger
          render={
            <Button
              variant="outline"
              className="w-full min-w-0 justify-between font-normal sm:w-52"
            />
          }
        >
          <ComboboxValue />
        </ComboboxTrigger>
        <ComboboxContent>
          <ComboboxInput showTrigger={false} placeholder={`Cari ${label.toLowerCase()}…`} />
          <ComboboxEmpty>Tidak ada pilihan yang cocok.</ComboboxEmpty>
          <ComboboxList>
            {options.map((option) => (
              <ComboboxItem key={option.value} value={option}>
                {option.label}
              </ComboboxItem>
            ))}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    </label>
  );
}

export function PlaceScopeBar({
  regencies, districts, categories, regencyCode, districtCode, categoryId, coverage,
  showMessages, onRegencyChange, onDistrictChange, onCategoryChange,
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
  const canRefresh = status === "none" || status === "stale" || status === "failed";

  return (
    <section aria-label="Wilayah dan kategori">
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end sm:gap-3">
        <Select label="Kabupaten/kota" placeholder="Pilih kabupaten/kota" value={regencyCode} options={regencies} onChange={onRegencyChange} />
        <Select label="Kecamatan" placeholder="Semua kecamatan" value={districtCode} options={districts} disabled={!regencyCode} onChange={onDistrictChange} />
        <Select wide label="Kategori" placeholder="Pilih kategori" value={categoryId ? String(categoryId) : ""} options={categories} onChange={onCategoryChange} />
        {categoryId && regencyCode && (
          <>
            <span className={`col-span-2 flex min-h-9 items-center gap-2 text-xs ${subtleText} sm:ml-auto`} role="status">
              <span aria-hidden="true" className={`size-2 rounded-full ${STATUS_DOTS[status]}`} />
              <span>
                <span className="font-medium text-radar-ink">{STATUS_LABELS[status]}</span>
                {coverage.updatedAt && ` · ${formatDate(coverage.updatedAt)}`}
              </span>
            </span>
            {status !== "fresh" && <button
              type="button"
              className={`${controlClass} col-span-2`}
              disabled={!canRefresh || request.isPending}
              title={canRefresh ? `Memakai ${coverage.cost} kuota` : undefined}
              onClick={coverage.send}
            >
              {request.isPending ? "Mengirim…"
                : status === "queued" || status === "running" ? "Sedang diproses"
                : `Perbarui data${coverage.cost > 1 ? ` (${coverage.cost} kuota)` : ""}`}
            </button>}
          </>
        )}
      </div>
      {coverage.isError && <p className="mt-2 text-xs text-red-800 dark:text-red-200" role="alert">Status coverage gagal dimuat.</p>}
      {showMessages && <CoverageMessages coverage={coverage} />}
    </section>
  );
}
