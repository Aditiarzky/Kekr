import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { DashboardLayout } from "../features/dashboard/components/DashboardLayout.js";
import { useMonitoredRegions } from "../features/regions/hooks/useMonitoredRegions.js";
import { useRequestCategories, useRequestRegions } from "../features/requests/hooks/useRequestCatalog.js";
import { usePlaceDetail, usePlacesList, usePlaceWatch } from "../features/places/hooks/usePlaces.js";
import { PlaceFiltersSection } from "../features/places/components/PlaceFiltersSection.js";
import { PlaceListSection } from "../features/places/components/PlaceListSection.js";
import { PlaceDetailContent } from "../features/places/components/PlaceDetailPanel.js";
import { PlaceDetailSheet } from "../features/places/components/PlaceDetailSheet.js";
import type {
  PlaceItem,
  PlaceRegionMatch,
  PlaceWebsiteType,
} from "../features/places/types/places.js";
import { useTransientMutationFeedback } from "../hooks/useTransientFeedback.js";

export function BusinessesPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const selectedId = id ? Number(id) : undefined;

  const monitoredRegions = useMonitoredRegions();
  const categories = useRequestCategories();
  const [regencyCode, setRegencyCode] = useState("");
  const [districtCode, setDistrictCode] = useState("");
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [websiteType, setWebsiteType] = useState<PlaceWebsiteType | undefined>();
  const [regionMatch, setRegionMatch] = useState<PlaceRegionMatch | undefined>();
  const [watched, setWatched] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const monitoredItems = monitoredRegions.query.data?.data ?? [];
  useEffect(() => {
    if (regencyCode || monitoredItems.length === 0) return;
    const defaultRegion = monitoredItems.find((region) => region.is_default) ?? monitoredItems[0];
    if (defaultRegion) setRegencyCode(defaultRegion.code);
  }, [monitoredItems, regencyCode]);

  const districtsQuery = useRequestRegions(regencyCode);
  const districts = (districtsQuery.data ?? []).map((district) => ({
    code: district.code,
    name: district.name,
  }));

  const categoryItems = categories.data ?? [];

  const query = useMemo(
    () => ({
      region_code: districtCode || regencyCode,
      category_id: categoryId ?? 0,
      website_type: websiteType,
      region_match: regionMatch,
      watched,
      q: searchQuery || undefined,
      limit: 20,
    }),
    [districtCode, regencyCode, categoryId, websiteType, regionMatch, watched, searchQuery],
  );

  const placesQuery = usePlacesList(query);
  const places = placesQuery.data?.pages.flatMap((page) => page.items) ?? [];
  const detailQuery = usePlaceDetail(selectedId);
  const placeWatch = usePlaceWatch();
  useTransientMutationFeedback(placeWatch);

  const watchingId = placeWatch.isPending
    ? placeWatch.variables?.id
    : undefined;

  function openPlace(place: PlaceItem) {
    navigate(`/dash/businesses/${place.id}`);
  }

  function clearFilters() {
    setDistrictCode("");
    setWebsiteType(undefined);
    setRegionMatch(undefined);
    setWatched(false);
    setSearchQuery("");
  }

  function toggleWatch(place: Pick<PlaceItem, "id" | "is_watched">) {
    placeWatch.mutate({ id: place.id, watched: place.is_watched });
  }

  return (
    <DashboardLayout pageTitle="Data usaha">
      <div className="min-w-0 space-y-5">
        <header>
          <h1 className="text-2xl font-semibold text-radar-ink">Data Usaha</h1>
          <p className="mt-1 text-sm leading-6 text-radar-muted">
            Jelajahi usaha dalam wilayah pantauan dan pantau hasil yang relevan.
          </p>
        </header>

        {monitoredItems.length === 0 && (
          <section className="border border-radar-border bg-radar-surface p-5" role="status">
            <p className="text-sm font-semibold text-radar-ink">Belum ada wilayah pantauan</p>
            <p className="mt-1 text-xs leading-5 text-radar-muted">
              Tambahkan wilayah sebelum melihat daftar usaha.
            </p>
            <button type="button" className="mt-3 min-h-11 border border-radar-border px-3 text-xs font-medium text-radar-primary" onClick={() => navigate("/dash/regions")}>
              Kelola wilayah
            </button>
          </section>
        )}

        {monitoredItems.length > 0 && (
          <PlaceFiltersSection
            regions={monitoredItems.map((region) => ({ code: region.code, name: region.name }))}
            districts={districts}
            categories={categoryItems.map((category) => ({ id: category.id, name: category.name }))}
            regencyCode={regencyCode}
            districtCode={districtCode}
            categoryId={categoryId}
            websiteType={websiteType}
            regionMatch={regionMatch}
            watched={watched}
            q={searchQuery}
            onRegencyChange={(code) => {
              setRegencyCode(code);
              setDistrictCode("");
            }}
            onDistrictChange={setDistrictCode}
            onCategoryChange={setCategoryId}
            onWebsiteTypeChange={setWebsiteType}
            onRegionMatchChange={setRegionMatch}
            onWatchedChange={setWatched}
            onSearchChange={setSearchQuery}
            onClear={clearFilters}
          />
        )}

        <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_23rem]">
          <section className="min-w-0 border border-radar-border bg-radar-surface" aria-label="Daftar usaha">
            {!regencyCode || !categoryId ? (
              <div className="px-5 py-12 text-center" role="status">
                <p className="text-sm font-semibold text-radar-ink">Pilih wilayah dan kategori</p>
                <p className="mt-1 text-xs leading-5 text-radar-muted">
                  Daftar usaha akan dimuat setelah kabupaten/kota dan kategori dipilih.
                </p>
              </div>
            ) : (
              <PlaceListSection
                places={places}
                loading={placesQuery.isLoading}
                fetchingMore={placesQuery.isFetchingNextPage}
                error={placesQuery.isError ? placesQuery.error : null}
                hasNextPage={Boolean(placesQuery.hasNextPage)}
                selectedId={selectedId}
                watchingId={watchingId}
                onOpen={openPlace}
                onRetry={() => void placesQuery.refetch()}
                onLoadMore={() => void placesQuery.fetchNextPage()}
                onToggleWatch={toggleWatch}
              />
            )}
          </section>

          {selectedId && (
            <aside className="hidden max-h-[calc(100svh-10rem)] overflow-y-auto border border-radar-border bg-radar-surface p-4 lg:block" aria-label="Detail usaha">
              {detailQuery.isLoading && <p className="py-8 text-sm text-radar-muted" role="status">Memuat detail usaha…</p>}
              {detailQuery.isError && (
                <div role="alert">
                  <p className="text-sm text-red-800 dark:text-red-200">Detail usaha gagal dimuat.</p>
                  <button type="button" className="mt-3 min-h-11 border border-radar-border px-3 text-xs" onClick={() => void detailQuery.refetch()}>
                    Coba lagi
                  </button>
                </div>
              )}
              {detailQuery.data && (
                <PlaceDetailContent
                  place={detailQuery.data}
                  watching={watchingId === detailQuery.data.id}
                  onToggleWatch={() => toggleWatch(detailQuery.data)}
                />
              )}
            </aside>
          )}
        </div>
      </div>

      <PlaceDetailSheet
        open={Boolean(selectedId)}
        place={detailQuery.data}
        loading={detailQuery.isLoading}
        error={
          detailQuery.isError
            ? detailQuery.error instanceof Error
              ? detailQuery.error.message
              : "Detail usaha gagal dimuat."
            : null
        }
        watching={Boolean(selectedId && watchingId === selectedId)}
        onOpenChange={(open) => {
          if (!open) navigate("/dash/businesses");
        }}
        onRetry={() => void detailQuery.refetch()}
        onToggleWatch={() => {
          if (detailQuery.data) toggleWatch(detailQuery.data);
        }}
      />
    </DashboardLayout>
  );
}
