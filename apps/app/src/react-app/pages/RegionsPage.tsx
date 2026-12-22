import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DashboardLayout } from "../features/dashboard/components/DashboardLayout.js";
import { useMonitoredRegions } from "../features/regions/hooks/useMonitoredRegions.js";
import { suggestRegionFromGeolocation } from "../features/regions/services/geolocation.js";
import { getGeolocationErrorMessage } from "../features/regions/services/geolocation-error.js";
import { api } from "../lib/api.js";
import { RegionMap } from "../features/regions/components/RegionMap.js";
import { RegionSummarySection } from "../features/regions/components/RegionSummarySection.js";
import {
  RegionSelectorSection,
  type CatalogRegion,
} from "../features/regions/components/RegionSelectorSection.js";
import { MonitoredRegionsSection } from "../features/regions/components/MonitoredRegionsSection.js";
import { LocationSuggestionDialog } from "../features/regions/components/LocationSuggestionDialog.js";
import {
  useTransientMutationFeedback,
  useTransientState,
} from "../hooks/useTransientFeedback.js";

export function RegionsPage() {
  const state = useMonitoredRegions();
  const [regionCode, setRegionCode] = useState("");
  const [activeRegionCode, setActiveRegionCode] = useState("");
  const [suggestion, setSuggestion] = useState<{ code: string; name: string } | null>(null);
  const [showSuggestionConfirmation, setShowSuggestionConfirmation] = useState(false);
  const [geoError, setGeoError] = useTransientState<string | null>(null, 7000);

  useTransientMutationFeedback(state.add);
  useTransientMutationFeedback(state.setDefault);
  useTransientMutationFeedback(state.remove);

  const regionsQuery = useQuery({
    queryKey: ["catalog", "regions", "level-2"],
    queryFn: () =>
      api.get<{ ok: boolean; data: CatalogRegion[] }>("/api/regions", { level: "2" }),
  });

  async function suggest() {
    setGeoError(null);
    try {
      const result = await suggestRegionFromGeolocation();
      if (!result) {
        setSuggestion(null);
        setGeoError(
          "Lokasi tidak dapat dipetakan ke tepat satu kabupaten/kota. Pilih wilayah secara manual.",
        );
        return;
      }
      setSuggestion(result);
      setShowSuggestionConfirmation(true);
    } catch (error) {
      setGeoError(getGeolocationErrorMessage(error));
    }
  }

  const items = state.query.data?.data ?? [];
  const catalogRegions = regionsQuery.data?.data ?? [];
  const selectedRegion = catalogRegions.find((region) => region.code === regionCode);
  const monitoredCodes = useMemo(
    () => new Set(items.map((item) => item.code)),
    [items],
  );
  const selectedIsMonitored = Boolean(regionCode && monitoredCodes.has(regionCode));
  const atLimit = items.length >= state.max;
  const canConfirmSuggestion = Boolean(
    suggestion &&
      catalogRegions.some((item) => item.code === suggestion.code) &&
      items.length < state.max &&
      !items.some((item) => item.code === suggestion.code),
  );

  function selectRegion(region: CatalogRegion) {
    setRegionCode(region.code);
    setActiveRegionCode(region.code);
  }

  function clearSelectedRegion(code: string) {
    if (regionCode === code) {
      setRegionCode("");
      setActiveRegionCode("");
    }
  }

  return (
    <DashboardLayout pageTitle="Wilayah pantauan">
      <div className="min-w-0 space-y-5">
        <header>
          <h1 className="text-2xl font-semibold text-radar-ink">Wilayah Pantauan</h1>
          <p className="mt-1 text-sm leading-6 text-radar-muted">
            Kelola kabupaten/kota yang menjadi cakupan data Anda.
          </p>
        </header>

        <RegionSummarySection items={items} max={state.max} />

        <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0">
            <RegionMap
            catalogRegions={catalogRegions}
            monitoredRegions={items.map((item) => ({
              code: item.code,
              name: item.name,
            }))}
            selectedCode={regionCode}
            onSelectRegion={selectRegion}
            />
          </div>

          <aside className="grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <RegionSelectorSection
              state={state}
              catalogRegions={catalogRegions}
              loadingCatalog={regionsQuery.isLoading}
              selectedRegion={selectedRegion}
              selectedIsMonitored={selectedIsMonitored}
              atLimit={atLimit}
              geoError={geoError}
              onRegionChange={(region) => {
                setRegionCode(region?.code ?? "");
                setActiveRegionCode(region?.code ?? "");
              }}
              onAdd={(code) => state.add.mutate(code)}
              onLocate={suggest}
            />

            <MonitoredRegionsSection
              state={state}
              items={items}
              activeRegionCode={activeRegionCode}
              onSelect={(item) => {
                setRegionCode(item.code);
                setActiveRegionCode(item.code);
              }}
              onRemoveSelection={clearSelectedRegion}
            />
          </aside>
        </div>
      </div>

      <LocationSuggestionDialog
        open={showSuggestionConfirmation}
        suggestion={suggestion}
        canConfirm={canConfirmSuggestion}
        state={state}
        onClose={() => setShowSuggestionConfirmation(false)}
        onConfirm={(code) =>
          state.add.mutate(code, {
            onSuccess: () => {
              setShowSuggestionConfirmation(false);
              setRegionCode(code);
              setActiveRegionCode(code);
            },
          })
        }
      />
    </DashboardLayout>
  );
}
