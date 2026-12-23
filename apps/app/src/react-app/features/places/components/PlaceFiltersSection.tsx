import { useMemo, useState } from "react";
import { TbSearch } from "react-icons/tb";
import {
  Combobox as ShadcnCombobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "../../../components/ui/combobox.js";
import { Button } from "../../../components/ui/button.js";
import type {
  PlaceRegionMatch,
  PlaceWebsiteType,
} from "../types/places.js";

export type PlaceFilterRegion = { code: string; name: string };
export type PlaceFilterDistrict = { code: string; name: string };
export type PlaceFilterCategory = { id: number; name: string };

type Option<T> = {
  value: T;
  label: string;
};

function SearchCombobox<T>({
  value,
  options,
  onChange,
  placeholder,
  disabled,
}: {
  value: T | undefined;
  options: Option<T>[];
  onChange: (value: T | undefined) => void;
  placeholder: string;
  disabled?: boolean;
}) {
  const [inputValue, setInputValue] = useState("");
  const filtered = useMemo(() => {
    const query = inputValue.trim().toLowerCase();
    if (!query) return options;
    return options.filter((option) => option.label.toLowerCase().includes(query));
  }, [inputValue, options]);

  const selected = options.find((option) => option.value === value);

  return (
    <ShadcnCombobox
      items={filtered}
      value={selected ?? null}
      onValueChange={(next: Option<T> | null) => onChange(next?.value)}
      onInputValueChange={setInputValue}
      itemToStringLabel={(option: Option<T> | null) => option?.label ?? ""}
      disabled={disabled}
    >
      <ComboboxInput className="w-full" placeholder={placeholder} disabled={disabled} />
      <ComboboxContent>
        <ComboboxList>
          {filtered.map((option) => (
            <ComboboxItem key={String(option.value)} value={option}>
              {option.label}
            </ComboboxItem>
          ))}
          {filtered.length === 0 && (
            <ComboboxEmpty>Tidak ada pilihan yang cocok</ComboboxEmpty>
          )}
        </ComboboxList>
      </ComboboxContent>
    </ShadcnCombobox>
  );
}

export function PlaceFiltersSection({
  regions,
  districts,
  categories,
  regencyCode,
  districtCode,
  categoryId,
  websiteType,
  regionMatch,
  watched,
  onRegencyChange,
  onDistrictChange,
  onCategoryChange,
  onWebsiteTypeChange,
  onRegionMatchChange,
  onWatchedChange,
  q,
  onSearchChange,
  onClear,
}: {
  regions: PlaceFilterRegion[];
  districts: PlaceFilterDistrict[];
  categories: PlaceFilterCategory[];
  regencyCode: string;
  districtCode: string;
  categoryId: number | undefined;
  websiteType: PlaceWebsiteType | undefined;
  regionMatch: PlaceRegionMatch | undefined;
  watched: boolean;
  onRegencyChange: (code: string) => void;
  onDistrictChange: (code: string) => void;
  onCategoryChange: (id: number | undefined) => void;
  onWebsiteTypeChange: (value: PlaceWebsiteType | undefined) => void;
  onRegionMatchChange: (value: PlaceRegionMatch | undefined) => void;
  onWatchedChange: (value: boolean) => void;
  q: string;
  onSearchChange: (value: string) => void;
  onClear: () => void;
}) {
  const regionOptions = regions.map((region) => ({
    value: region.code,
    label: region.name,
  }));
  const districtOptions = districts.map((district) => ({
    value: district.code,
    label: district.name,
  }));
  const categoryOptions = categories.map((category) => ({
    value: category.id,
    label: category.name,
  }));
  const websiteOptions: Option<PlaceWebsiteType | "">[] = [
    { value: "", label: "Semua kehadiran" },
    { value: "website", label: "Website" },
    { value: "instagram", label: "Instagram" },
    { value: "facebook", label: "Facebook" },
    { value: "tiktok", label: "TikTok" },
    { value: "whatsapp", label: "WhatsApp" },
    { value: "linkinbio", label: "Link-in-bio" },
    { value: "marketplace", label: "Marketplace" },
    { value: "other", label: "Lainnya" },
  ];
  const matchOptions: Option<PlaceRegionMatch | "">[] = [
    { value: "", label: "Semua pencocokan" },
    { value: "matched", label: "Cocok" },
    { value: "review", label: "Perlu tinjau" },
    { value: "unmatched", label: "Tidak cocok" },
  ];

  const hasFilter =
    Boolean(regencyCode) ||
    Boolean(districtCode) ||
    Boolean(categoryId) ||
    Boolean(websiteType) ||
    Boolean(regionMatch) ||
    Boolean(q) ||
    watched;

  return (
    <section className="border border-radar-border bg-radar-surface p-3 sm:p-4" aria-label="Filter data usaha">
      <label className="mb-3 block min-w-0 text-xs font-medium text-radar-ink">
        Cari usaha
        <div className="relative mt-1">
          <TbSearch className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-radar-muted" aria-hidden="true" />
          <input
            type="search"
            value={q}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder="Nama, alamat, atau kategori usaha"
            className="h-11 w-full border border-radar-border bg-radar-canvas pl-9 pr-3 text-sm text-radar-ink outline-none focus:border-radar-primary"
          />
        </div>
      </label>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
        <label className="block min-w-0 text-xs font-medium text-radar-ink">
          Kabupaten/Kota
          <div className="mt-1">
            <SearchCombobox
              value={regencyCode || undefined}
              options={regionOptions}
              onChange={(value) => onRegencyChange(value ?? "")}
              placeholder="Pilih kabupaten/kota"
              disabled={regions.length === 0}
            />
          </div>
        </label>
        <label className="block min-w-0 text-xs font-medium text-radar-ink">
          Kecamatan
          <div className="mt-1">
            <SearchCombobox
              value={districtCode || undefined}
              options={districtOptions}
              onChange={(value) => onDistrictChange(value ?? "")}
              placeholder="Semua kecamatan"
              disabled={!regencyCode || districts.length === 0}
            />
          </div>
        </label>
        <label className="block min-w-0 text-xs font-medium text-radar-ink">
          Kategori
          <div className="mt-1">
            <SearchCombobox
              value={categoryId}
              options={categoryOptions}
              onChange={onCategoryChange}
              placeholder="Pilih kategori"
              disabled={categories.length === 0}
            />
          </div>
        </label>
        <label className="block min-w-0 text-xs font-medium text-radar-ink">
          Kehadiran digital
          <div className="mt-1">
            <SearchCombobox
              value={websiteType ?? ""}
              options={websiteOptions}
              onChange={(value) =>
                onWebsiteTypeChange(
                  value ? (value as PlaceWebsiteType) : undefined,
                )
              }
              placeholder="Semua kehadiran"
            />
          </div>
        </label>
        <label className="block min-w-0 text-xs font-medium text-radar-ink">
          Pencocokan wilayah
          <div className="mt-1">
            <SearchCombobox
              value={regionMatch ?? ""}
              options={matchOptions}
              onChange={(value) =>
                onRegionMatchChange(
                  value ? (value as PlaceRegionMatch) : undefined,
                )
              }
              placeholder="Semua pencocokan"
            />
          </div>
        </label>
        <div className="flex items-end">
          <button
            type="button"
            role="switch"
            aria-checked={watched}
            onClick={() => onWatchedChange(!watched)}
            className="flex min-h-11 w-full items-center justify-between border border-radar-border px-3 text-left text-xs font-medium text-radar-ink transition-colors hover:border-radar-primary hover:bg-radar-soft"
          >
            Dipantau saya
            <span className={`ml-3 border px-2 py-1 ${watched ? "border-radar-primary bg-radar-primary text-white" : "border-radar-border bg-radar-canvas text-radar-muted"}`}>
              {watched ? "Aktif" : "Semua"}
            </span>
          </button>
        </div>
      </div>
      {hasFilter && (
        <div className="mt-3 flex justify-end">
          <Button type="button" variant="ghost" size="sm" className="min-h-11 tracking-normal normal-case text-radar-primary" onClick={onClear}>
            Hapus filter
          </Button>
        </div>
      )}
    </section>
  );
}
