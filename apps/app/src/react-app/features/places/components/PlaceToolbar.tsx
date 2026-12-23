import { TbDownload, TbSearch } from "react-icons/tb";
import type { PlaceSort } from "../types/places.js";
import { activeClass, controlClass, subtleText } from "./Tag.js";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "../../../components/ui/combobox.js";

export type PlaceView = "list" | "split" | "map";

export const FILTER_CHIPS = [
  { key: "website", value: "none", label: "Tanpa website" },
  { key: "website", value: "whatsapp", label: "WhatsApp" },
  { key: "website", value: "website", label: "Punya website" },
  { key: "rating", value: "4", label: "Rating ≥ 4" },
  { key: "phone", value: "1", label: "Punya telepon" },
  { key: "incomplete", value: "1", label: "Profil belum lengkap" },
  { key: "uncertain", value: "1", label: "Lokasi belum pasti" },
  { key: "watched", value: "1", label: "Dipantau saya" },
] as const;

const SORTS: { value: PlaceSort; label: string }[] = [
  { value: "score_asc", label: "Skor terendah (prioritas lead)" },
  { value: "score_desc", label: "Skor tertinggi" },
  { value: "rating_desc", label: "Rating tertinggi" },
  { value: "reviews_desc", label: "Ulasan terbanyak" },
  { value: "name_asc", label: "Nama A–Z" },
];

export function PlaceToolbar({
  search, sort, view, params, activeCount, exporting, canExport,
  onSearch, onSort, onView, onToggle, onReset, onExport,
}: {
  search: string;
  sort: PlaceSort;
  view: PlaceView;
  params: URLSearchParams;
  activeCount: number;
  exporting: boolean;
  canExport: boolean;
  onSearch: (value: string) => void;
  onSort: (value: PlaceSort) => void;
  onView: (value: PlaceView) => void;
  onToggle: (key: string, value: string) => void;
  onReset: () => void;
  onExport: () => void;
}) {
  const sortOptions = SORTS.map((item) => item.label);
  const selectedSort = SORTS.find((item) => item.value === sort)?.label ?? SORTS[0]?.label ?? "";
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <label className="relative w-full min-w-0 md:w-auto md:flex-1">
          <span className="sr-only">Cari usaha</span>
          <TbSearch aria-hidden="true" className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 ${subtleText}`} />
          <input
            type="search"
            value={search}
            maxLength={120}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Cari nama, alamat, atau kecamatan…"
            className="min-h-11 w-full border border-radar-border bg-radar-surface pl-9 pr-3 text-base text-radar-ink focus-visible:outline-2 focus-visible:outline-radar-primary md:text-sm lg:min-h-9"
          />
        </label>
        <Combobox
          items={sortOptions}
          value={selectedSort}
          onValueChange={(value: string | null) => {
            const next = SORTS.find((item) => item.label === value);
            if (next) onSort(next.value);
          }}
        >
          <ComboboxInput
            aria-label="Urutkan"
            placeholder="Urutkan"
            className="w-full sm:w-56"
          />
          <ComboboxContent>
            <ComboboxEmpty>Tidak ada pilihan urutan.</ComboboxEmpty>
            <ComboboxList>
              {(item) => (
                <ComboboxItem key={item} value={item}>
                  {item}
                </ComboboxItem>
              )}
            </ComboboxList>
          </ComboboxContent>
        </Combobox>
        <div className="flex flex-1 sm:flex-none" role="group" aria-label="Tampilan">
          {([["list", "Daftar"], ["split", "Split"], ["map", "Peta"]] as const).map(([value, label]) => (
            <button key={value} type="button" aria-pressed={view === value} className={`${controlClass} -ml-px flex-1 first:ml-0 ${view === value ? activeClass : ""}`} onClick={() => onView(value)}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" className={controlClass} disabled={!canExport || exporting} onClick={onExport} aria-label="Ekspor CSV">
          <TbDownload aria-hidden="true" />
          <span className="hidden sm:inline">{exporting ? "Menyiapkan…" : "Ekspor CSV"}</span>
        </button>
      </div>
      {/* Satu baris yang bisa digeser di layar kecil agar hasil tidak terdorong ke bawah. */}
      <div className="flex gap-1.5 overflow-x-auto p-0.5 md:flex-wrap md:overflow-visible" role="group" aria-label="Filter">
        {FILTER_CHIPS.map((chip) => {
          const active = params.get(chip.key) === chip.value;
          return (
            <button key={chip.label} type="button" aria-pressed={active} className={`${controlClass} shrink-0 rounded-full lg:min-h-8 ${active ? activeClass : ""}`} onClick={() => onToggle(chip.key, chip.value)}>
              {chip.label}{active && <span aria-hidden="true">×</span>}
            </button>
          );
        })}
        {activeCount > 0 && (
          <button type="button" className="min-h-11 shrink-0 cursor-pointer px-2 text-xs font-medium text-radar-primary underline underline-offset-4 lg:min-h-8" onClick={onReset}>
            Reset filter ({activeCount})
          </button>
        )}
      </div>
    </div>
  );
}
