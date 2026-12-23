import { TbDownload, TbSearch } from "react-icons/tb";
import type { PlaceSort } from "../types/places.js";
import { AppSelect } from "../../../components/app-select.js";
import { Button } from "../../../components/ui/button.js";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "../../../components/ui/input-group.js";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "../../../components/ui/toggle-group.js";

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
  search,
  sort,
  view,
  params,
  activeCount,
  exporting,
  canExport,
  onSearch,
  onSort,
  onView,
  onToggle,
  onReset,
  onExport,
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
  const selectedSort =
    SORTS.find((item) => item.value === sort)?.label ?? SORTS[0]?.label ?? "";
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <InputGroup className="max-lg:h-11 md:w-auto md:min-w-64 md:flex-1">
          <InputGroupAddon className="pl-3">
            <TbSearch aria-hidden="true" />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            aria-label="Cari usaha"
            value={search}
            maxLength={120}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Cari nama, alamat, atau kecamatan…"
          />
        </InputGroup>
        <AppSelect
          aria-label="Urutkan"
          value={sort}
          onChange={(value) => onSort(value as PlaceSort)}
          options={SORTS}
          className="sm:w-64"
        />
        <ToggleGroup
          aria-label="Tampilan"
          value={[view]}
          onValueChange={(next) => next[0] && onView(next[0] as PlaceView)}
          className="flex-1 flex-nowrap sm:flex-none"
        >
          {(
            [
              ["list", "Daftar"],
              ["split", "Split"],
              ["map", "Peta"],
            ] as const
          ).map(([value, label]) => (
            <ToggleGroupItem key={value} value={value} className="h-10 flex-1">
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <Button
          type="button"
          variant="outline"
          className="bg-card px-3 max-lg:min-h-11"
          disabled={!canExport || exporting}
          onClick={onExport}
          aria-label="Ekspor CSV"
        >
          <TbDownload aria-hidden="true" />
          <span className="hidden sm:inline">
            {exporting ? "Menyiapkan…" : "Ekspor CSV"}
          </span>
        </Button>
      </div>
      {/* Satu baris yang bisa digeser di layar kecil agar hasil tidak terdorong ke bawah. */}
      <div
        className="flex gap-1.5 overflow-x-auto p-0.5 md:flex-wrap md:overflow-visible"
        role="group"
        aria-label="Filter"
      >
        {FILTER_CHIPS.map((chip) => {
          const active = params.get(chip.key) === chip.value;
          return (
            <Button
              key={chip.label}
              type="button"
              size="sm"
              variant={active ? "default" : "outline"}
              aria-pressed={active}
              className={`px-3 max-lg:min-h-11 ${active ? "" : "bg-card"}`}
              onClick={() => onToggle(chip.key, chip.value)}
            >
              {chip.label}
              {active && <span aria-hidden="true">×</span>}
            </Button>
          );
        })}
        {activeCount > 0 && (
          <Button
            type="button"
            size="sm"
            variant="link"
            className="px-2 max-lg:min-h-11"
            onClick={onReset}
          >
            Reset filter ({activeCount})
          </Button>
        )}
      </div>
    </div>
  );
}
