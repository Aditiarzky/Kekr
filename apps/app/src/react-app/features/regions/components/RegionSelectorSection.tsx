import { useMemo, useState } from "react";
import { TbCheck, TbLocation, TbMapPin, TbPlus } from "react-icons/tb";
import { Button } from "../../../components/ui/button.js";
import {
  Combobox as ShadcnCombobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "../../../components/ui/combobox.js";
import type { useMonitoredRegions } from "../hooks/useMonitoredRegions.js";

export type CatalogRegion = {
  code: string;
  name: string;
  kind: string | null;
};

type RegionSelectorProps = {
  state: ReturnType<typeof useMonitoredRegions>;
  catalogRegions: CatalogRegion[];
  loadingCatalog: boolean;
  selectedRegion: CatalogRegion | undefined;
  selectedIsMonitored: boolean;
  atLimit: boolean;
  geoError: string | null;
  onRegionChange: (region: CatalogRegion | undefined) => void;
  onAdd: (code: string) => void;
  onLocate: () => void;
};

function RegionCombobox({
  value,
  onChange,
  options,
  disabled,
  placeholder,
}: {
  value: CatalogRegion | undefined;
  onChange: (region: CatalogRegion | undefined) => void;
  options: CatalogRegion[];
  disabled?: boolean;
  placeholder: string;
}) {
  const [inputValue, setInputValue] = useState("");
  const filtered = useMemo(() => {
    const query = inputValue.trim().toLowerCase();
    if (!query) return options;
    return options.filter((region) =>
      region.name.toLowerCase().includes(query),
    );
  }, [inputValue, options]);

  return (
    <ShadcnCombobox
      items={filtered}
      value={value ?? null}
      onValueChange={(nextValue: CatalogRegion | null) =>
        onChange(nextValue ?? undefined)
      }
      onInputValueChange={setInputValue}
      itemToStringLabel={(region: CatalogRegion | null) => region?.name ?? ""}
      disabled={disabled}
    >
      <ComboboxInput
        className="w-full"
        placeholder={placeholder}
        disabled={disabled}
      />
      <ComboboxContent>
        <ComboboxList>
          {filtered.map((region) => (
            <ComboboxItem key={region.code} value={region}>
              <span className="flex min-w-0 flex-1 flex-col">
                <span>{region.name}</span>
                <span className="text-[11px] text-radar-muted">
                  {region.code}
                </span>
              </span>
            </ComboboxItem>
          ))}
          {filtered.length === 0 && (
            <ComboboxEmpty>Tidak ada wilayah yang cocok</ComboboxEmpty>
          )}
        </ComboboxList>
      </ComboboxContent>
    </ShadcnCombobox>
  );
}

export function RegionSelectorSection({
  state,
  catalogRegions,
  loadingCatalog,
  selectedRegion,
  selectedIsMonitored,
  atLimit,
  geoError,
  onRegionChange,
  onAdd,
  onLocate,
}: RegionSelectorProps) {
  return (
    <section
      className="border border-radar-border bg-radar-surface p-4"
      aria-labelledby="add-region-title"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2
            id="add-region-title"
            className="text-base font-semibold text-radar-ink"
          >
            Tambah wilayah
          </h2>
          <p className="mt-1 text-xs leading-5 text-radar-muted">
            Cari kabupaten/kota atau pilih langsung pada peta.
          </p>
        </div>
        <TbMapPin
          className="size-5 shrink-0 text-radar-primary"
          aria-hidden="true"
        />
      </div>

      <label className="mt-4 block text-xs font-medium text-radar-ink">
        Kabupaten/Kota
        <div className="mt-1">
          <RegionCombobox
            value={selectedRegion}
            onChange={onRegionChange}
            options={catalogRegions}
            disabled={loadingCatalog || atLimit}
            placeholder={
              loadingCatalog ? "Memuat wilayah…" : "Cari kabupaten/kota"
            }
          />
        </div>
      </label>

      {selectedRegion && (
        <div className="mt-3 border border-radar-border bg-radar-canvas p-3">
          <p className="text-sm font-semibold text-radar-ink">
            {selectedRegion.name}
          </p>
          <p className="mt-0.5 text-xs text-radar-muted">
            {selectedRegion.code} · {selectedRegion.kind ?? "Kabupaten/kota"}
          </p>
          {selectedIsMonitored && (
            <p className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-radar-success">
              <TbCheck aria-hidden="true" />
              Sudah dipantau
            </p>
          )}
        </div>
      )}

      {geoError && (
        <p
          className="mt-3 border border-red-300 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
          role="alert"
        >
          {geoError}
        </p>
      )}
      {state.add.error && (
        <p
          className="mt-3 border border-red-300 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
          role="alert"
        >
          Wilayah gagal ditambahkan. {state.add.error.message}
        </p>
      )}
      {state.add.isSuccess && state.add.data?.data.state !== "existing" && (
        <p
          className="mt-3 border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100"
          role="status"
        >
          Wilayah berhasil ditambahkan.
        </p>
      )}

      <div className="mt-4 flex flex-col gap-2 ">
        <Button
          type="button"
          className="min-h-11 w-full tracking-normal normal-case sm:flex-1 xl:flex-none"
          disabled={
            !selectedRegion ||
            atLimit ||
            selectedIsMonitored ||
            state.add.isPending
          }
          onClick={() => selectedRegion && onAdd(selectedRegion.code)}
        >
          <TbPlus aria-hidden="true" />
          {state.add.isPending
            ? "Menambahkan…"
            : selectedIsMonitored
              ? "Sudah dipantau"
              : "Tambah pantauan"}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 w-full tracking-normal normal-case sm:flex-1 xl:flex-none"
          onClick={onLocate}
        >
          <TbLocation aria-hidden="true" />
          Gunakan lokasi saya
        </Button>
      </div>
    </section>
  );
}
