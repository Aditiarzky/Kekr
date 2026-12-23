import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { TbLocation, TbPlus } from "react-icons/tb";
import { AppCombobox } from "../components/app-combobox.js";
import { Button } from "../components/ui/button.js";
import { DashboardLayout } from "../features/dashboard/components/DashboardLayout.js";
import { LocationSuggestionDialog } from "../features/regions/components/LocationSuggestionDialog.js";
import { MonitoredRegionsSection } from "../features/regions/components/MonitoredRegionsSection.js";
import { RegionMap } from "../features/regions/components/RegionMap.js";
import { useMonitoredRegions } from "../features/regions/hooks/useMonitoredRegions.js";
import { suggestRegionFromGeolocation } from "../features/regions/services/geolocation.js";
import { getGeolocationErrorMessage } from "../features/regions/services/geolocation-error.js";
import { useTransientMutationFeedback, useTransientState } from "../hooks/useTransientFeedback.js";
import { api } from "../lib/api.js";

type CatalogRegion = { code: string; name: string; kind: string | null };

export function RegionsPage() {
  const state = useMonitoredRegions();
  const [regionCode, setRegionCode] = useState("");
  const [focus, setFocus] = useState<{ code: string; key: number } | null>(null);
  const [suggestion, setSuggestion] = useState<{ code: string; name: string } | null>(null);
  const [geoError, setGeoError] = useTransientState<string | null>(null, 7000);
  const [locating, setLocating] = useState(false);

  useTransientMutationFeedback(state.add);
  useTransientMutationFeedback(state.setDefault);
  useTransientMutationFeedback(state.remove);

  const regionsQuery = useQuery({
    queryKey: ["catalog", "regions", "level-2"],
    queryFn: () => api.get<{ ok: boolean; data: CatalogRegion[] }>("/api/regions", { level: "2" }),
  });

  const items = state.query.data?.data ?? [];
  const catalog = regionsQuery.data?.data ?? [];
  const selected = catalog.find((region) => region.code === regionCode);
  const isMonitored = (code: string) => items.some((item) => item.code === code);
  const atLimit = items.length >= state.max;

  function focusRegion(code: string) {
    setRegionCode(code);
    setFocus({ code, key: Date.now() });
  }

  async function suggest() {
    setGeoError(null);
    setLocating(true);
    try {
      const result = await suggestRegionFromGeolocation();
      if (!result) {
        setGeoError("Lokasi tidak dapat dipetakan ke tepat satu kabupaten/kota. Pilih wilayah secara manual.");
        return;
      }
      setSuggestion(result);
    } catch (error) {
      setGeoError(getGeolocationErrorMessage(error));
    } finally {
      setLocating(false);
    }
  }

  const error = geoError
    ?? (state.add.error && `Wilayah gagal ditambahkan. ${state.add.error.message}`)
    ?? (regionsQuery.isError ? "Daftar wilayah gagal dimuat." : null);

  return (
    <DashboardLayout pageTitle="Wilayah pantauan">
      <div className="min-w-0 space-y-3">
        <p className="text-sm text-radar-ink/70">
          Pilih hingga {state.max} kabupaten/kota yang ingin Anda pantau datanya.
        </p>

        <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <RegionMap
            catalogRegions={catalog}
            monitoredRegions={items.map(({ code, name }) => ({ code, name }))}
            selectedCode={regionCode}
            focus={focus}
            onSelectRegion={(region) => setRegionCode(region.code)}
            header={
              <>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <AppCombobox
                    aria-label="Cari kabupaten atau kota"
                    placeholder={regionsQuery.isLoading ? "Memuat wilayah…" : "Cari kabupaten atau kota"}
                    disabled={regionsQuery.isLoading}
                    options={catalog.map((region) => ({ value: region.code, label: region.name }))}
                    value={selected ? { value: selected.code, label: selected.name } : null}
                    onChange={(option) => (option ? focusRegion(option.value) : setRegionCode(""))}
                  />
                  <Button type="button" variant="outline" className="shrink-0 bg-card max-lg:min-h-11" disabled={locating} onClick={() => void suggest()}>
                    <TbLocation aria-hidden="true" />
                    {locating ? "Mencari lokasi…" : "Lokasi saya"}
                  </Button>
                </div>
                {error && <p className="text-xs text-red-800 dark:text-red-200" role="alert">{error}</p>}
              </>
            }
            action={
              selected && (
                <Button
                  type="button"
                  className="max-lg:min-h-11"
                  disabled={isMonitored(selected.code) || atLimit || state.add.isPending}
                  onClick={() => state.add.mutate(selected.code)}
                >
                  <TbPlus aria-hidden="true" />
                  {state.add.isPending ? "Menambahkan…"
                    : isMonitored(selected.code) ? "Sudah dipantau"
                    : atLimit ? "Slot penuh"
                    : "Tambah pantauan"}
                </Button>
              )
            }
          />

          <MonitoredRegionsSection
            state={state}
            items={items}
            activeRegionCode={regionCode}
            onSelect={(item) => focusRegion(item.code)}
            onRemoved={(code) => { if (code === regionCode) setRegionCode(""); }}
          />
        </div>
      </div>

      <LocationSuggestionDialog
        suggestion={suggestion}
        canConfirm={Boolean(suggestion && !atLimit && !isMonitored(suggestion.code) && catalog.some((item) => item.code === suggestion.code))}
        state={state}
        onClose={() => setSuggestion(null)}
        onConfirm={(code) =>
          state.add.mutate(code, {
            onSuccess: () => {
              setSuggestion(null);
              focusRegion(code);
            },
          })
        }
      />
    </DashboardLayout>
  );
}
