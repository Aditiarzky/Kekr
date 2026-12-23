import { Button } from "../components/ui/button.js";
import { keepPreviousData, useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { DashboardLayout } from "../features/dashboard/components/DashboardLayout.js";
import { DataRequestPanel } from "../features/places/components/DataRequestPanel.js";
import { DigitalSummary } from "../features/places/components/DigitalSummary.js";
import { PlaceDetailContent } from "../features/places/components/PlaceDetailPanel.js";
import { PlaceDetailSheet } from "../features/places/components/PlaceDetailSheet.js";
import { PlaceList } from "../features/places/components/PlaceList.js";
import { PlaceMap } from "../features/places/components/PlaceMap.js";
import { PlaceScopeBar } from "../features/places/components/PlaceScopeBar.js";
import { PlaceToolbar, type PlaceView } from "../features/places/components/PlaceToolbar.js";
import { subtleText } from "../features/places/components/Tag.js";
import { useCoverageState } from "../features/places/hooks/useCoverageState.js";
import { placeKeys, usePlaceDetail, usePlaceWatch } from "../features/places/hooks/usePlaces.js";
import { exportPlacesCsv, listPlaces } from "../features/places/services/places.api.js";
import type { DigitalTier, PlaceItem, PlaceSort, PlacesListQuery, PlaceWebsiteType } from "../features/places/types/places.js";
import { Skeleton } from "../components/ui/skeleton.js";
import { useMonitoredRegions } from "../features/regions/hooks/useMonitoredRegions.js";
import { useRequestCategories, useRequestRegions } from "../features/requests/hooks/useRequestCatalog.js";
import { useTransientMutationFeedback } from "../hooks/useTransientFeedback.js";

const desktopQuery = "(min-width: 1024px)";
function useIsDesktop() {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(desktopQuery);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    () => window.matchMedia(desktopQuery).matches,
  );
}

const CHIP_KEYS = ["website", "rating", "phone", "incomplete", "uncertain", "watched"];
const FILTER_KEYS = ["website", "rating", "phone", "incomplete", "uncertain", "watched", "tier", "q"];

export function BusinessesPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const routeId = id ? Number(id) : undefined;
  const isDesktop = useIsDesktop();

  // Pilihan disimpan di URL agar tidak hilang saat halaman dimuat ulang atau dibagikan.
  const [params, setParams] = useSearchParams();
  const update = useCallback((changes: Record<string, string | undefined>) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    }, { replace: true });
  }, [setParams]);

  const monitoredRegions = useMonitoredRegions();
  const monitored = monitoredRegions.query.data?.data ?? [];
  const fallbackRegion = monitored.find((region) => region.is_default) ?? monitored[0];
  const regencyCode = params.get("kab") ?? fallbackRegion?.code ?? "";
  const districtCode = params.get("kec") ?? "";
  const categoryId = Number(params.get("kategori")) || undefined;
  const view = (params.get("view") as PlaceView) || "split";
  const sort = (params.get("sort") as PlaceSort) || "score_asc";
  const tier = (params.get("tier") as DigitalTier) || undefined;

  const categories = useRequestCategories();
  const districts = useRequestRegions(regencyCode || undefined);
  const coverage = useCoverageState(categoryId, regencyCode, districtCode);

  const [search, setSearch] = useState(params.get("q") ?? "");
  useEffect(() => {
    const timer = setTimeout(() => {
      if (search.trim() !== (params.get("q") ?? "")) update({ q: search.trim() || undefined });
    }, 350);
    return () => clearTimeout(timer);
  }, [search, params, update]);

  const query: PlacesListQuery = {
    region_code: districtCode || regencyCode,
    category_id: categoryId ?? 0,
    q: params.get("q") ?? undefined,
    website_type: (params.get("website") as PlaceWebsiteType) || undefined,
    min_rating: Number(params.get("rating")) || undefined,
    has_phone: params.has("phone"),
    incomplete: params.has("incomplete"),
    location_uncertain: params.has("uncertain"),
    watched: params.has("watched"),
    tier,
    sort,
    limit: 20,
  };
  const ready = Boolean(query.region_code && query.category_id);

  const placesQuery = useInfiniteQuery({
    queryKey: placeKeys.list(query),
    enabled: ready,
    placeholderData: keepPreviousData,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => listPlaces({ ...query, cursor: pageParam }).then((response) => response.data),
    getNextPageParam: (lastPage) => (lastPage.has_next_page ? lastPage.next_cursor ?? undefined : undefined),
  });
  const places = useMemo(() => placesQuery.data?.pages.flatMap((page) => page.items) ?? [], [placesQuery.data]);
  const firstPage = placesQuery.data?.pages[0];

  // Di desktop, usaha pertama langsung tersorot seperti pada wireframe.
  const selectedId = routeId ?? (isDesktop ? places[0]?.id : undefined);
  const detail = usePlaceDetail(selectedId);
  const placeWatch = usePlaceWatch();
  useTransientMutationFeedback(placeWatch);
  const watchingId = placeWatch.isPending ? placeWatch.variables?.id : undefined;
  const toggleWatch = (place: Pick<PlaceItem, "id" | "is_watched">) =>
    placeWatch.mutate({ id: place.id, watched: place.is_watched });

  const queryClient = useQueryClient();
  const exporter = useMutation({
    mutationFn: () => exportPlacesCsv(query),
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "data-usaha.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      void queryClient.invalidateQueries({ queryKey: ["requests", "list"] });
    },
  });

  const select = (placeId: number) => navigate({ pathname: `/dash/businesses/${placeId}`, search: params.toString() }, { replace: true });
  const closeDetail = () => navigate({ pathname: "/dash/businesses", search: params.toString() }, { replace: true });
  const showDetail = (placeId: number) => {
    // Dari tampilan peta penuh, buka tampilan split agar detailnya terlihat.
    const next = new URLSearchParams(params);
    next.set("view", "split");
    navigate({ pathname: `/dash/businesses/${placeId}`, search: next.toString() }, { replace: true });
  };
  const { fetchNextPage } = placesQuery;
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage]);

  // Ganti wilayah, kategori, atau filter berarti detail lama tidak lagi relevan.
  const change = (changes: Record<string, string | undefined>) => {
    exporter.reset();
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    navigate({ pathname: "/dash/businesses", search: next.toString() }, { replace: true });
  };

  const regionName = [
    monitored.find((region) => region.code === regencyCode)?.name,
    districts.data?.find((region) => region.code === districtCode)?.name ?? "Semua kecamatan",
  ].filter(Boolean).join(" · ");
  const categoryName = categories.data?.find((category) => category.id === categoryId)?.name ?? "";

  const hasFilter = FILTER_KEYS.some((key) => params.has(key));
  const noData = ready && !placesQuery.isLoading && !placesQuery.isPlaceholderData && !placesQuery.isError && !hasFilter && firstPage?.total === 0;

  const message = (title: string, body: string) => (
    <section className="border border-radar-border bg-radar-surface px-5 py-12 text-center" role="status">
      <p className="text-sm font-semibold text-radar-ink">{title}</p>
      <p className={`mt-1 text-xs leading-5 ${subtleText}`}>{body}</p>
    </section>
  );

  const detailPanel = isDesktop && (
    <section className="min-h-0 min-w-0 flex-1 overflow-y-auto" aria-label="Detail usaha">
      {detail.isLoading && <p className={`p-4 text-sm ${subtleText}`} role="status">Memuat detail usaha…</p>}
      {detail.isError && (
        <div className="p-4" role="alert">
          <p className="text-sm text-red-800 dark:text-red-200">Detail usaha gagal dimuat.</p>
          <Button variant="outline" type="button" className="bg-card max-lg:min-h-11 ` mt-3`" onClick={() => void detail.refetch()}>Coba lagi</Button>
        </div>
      )}
      {detail.data && (
        <PlaceDetailContent key={detail.data.id} place={detail.data} watching={watchingId === detail.data.id} onToggleWatch={() => toggleWatch(detail.data)} />
      )}
    </section>
  );

  const map = (height: string) => (
    <PlaceMap className={height} places={places} selectedId={selectedId} onSelect={select} onDetail={showDetail} showPopup={view === "map"} />
  );

  function results() {
    if (!ready) return message("Pilih wilayah dan kategori", "Daftar usaha dimuat setelah kabupaten/kota dan kategori dipilih.");
    if (placesQuery.isLoading) {
      return (
        <div className="space-y-px border border-radar-border bg-radar-surface" role="status" aria-label="Memuat daftar usaha">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex gap-3 p-4">
              <Skeleton className="size-12" />
              <div className="flex-1 space-y-2"><Skeleton className="h-4 w-2/5" /><Skeleton className="h-3 w-3/5" /></div>
            </div>
          ))}
        </div>
      );
    }
    if (placesQuery.isError) {
      return (
        <section className="border border-radar-border bg-radar-surface p-8 text-center" role="alert">
          <p className="text-sm text-red-800 dark:text-red-200">{placesQuery.error.message}</p>
          <Button variant="outline" type="button" className="bg-card max-lg:min-h-11 ` mt-3`" onClick={() => void placesQuery.refetch()}>Coba lagi</Button>
        </section>
      );
    }
    if (places.length === 0) return message("Tidak ada usaha yang cocok", "Ubah atau reset filter untuk melihat hasil lain.");

    // Di desktop tinggi area kerja mengikuti layar: daftar dan detail bergulir sendiri.
    const frame = "border border-radar-border bg-radar-surface lg:h-[calc(100svh-6rem)] lg:min-h-[36rem]";
    if (view === "map") return <div className={`${frame} flex`}>{map("h-[70svh] w-full lg:h-full")}</div>;
    return (
      <div className={`${frame} flex flex-col lg:grid lg:grid-cols-[minmax(20rem,24rem)_minmax(0,1fr)] lg:grid-rows-1`}>
        <div className="flex min-h-0 min-w-0 flex-col lg:border-r lg:border-radar-border">
          <PlaceList
            places={places}
            total={firstPage?.total ?? 0}
            selectedId={selectedId}
            watchingId={watchingId}
            hasNextPage={Boolean(placesQuery.hasNextPage)}
            fetchingMore={placesQuery.isFetchingNextPage}
            refreshing={placesQuery.isPlaceholderData}
            onSelect={select}
            onLoadMore={loadMore}
            onToggleWatch={toggleWatch}
          />
        </div>
        {(isDesktop || view === "split") && (
          <div className="order-first flex min-h-0 min-w-0 flex-col border-b border-radar-border lg:order-none lg:border-b-0">
            {view === "split" && map("h-56 shrink-0 lg:h-[38%] lg:border-b lg:border-radar-border")}
            {detailPanel}
          </div>
        )}
      </div>
    );
  }

  return (
    <DashboardLayout pageTitle="Data usaha">
      <div className="min-w-0 space-y-3">
        {!monitoredRegions.query.isLoading && monitored.length === 0 ? (
          <section className="border border-radar-border bg-radar-surface p-5" role="status">
            <p className="text-sm font-semibold text-radar-ink">Belum ada wilayah pantauan</p>
            <p className="mt-1 text-xs leading-5 text-radar-muted">Tambahkan wilayah sebelum melihat daftar usaha.</p>
            <Button variant="outline" type="button" className="bg-card max-lg:min-h-11 ` mt-3`" onClick={() => navigate("/dash/regions")}>Kelola wilayah</Button>
          </section>
        ) : (
          <>
            <PlaceScopeBar
              regencies={monitored.map((region) => ({ value: region.code, label: region.name }))}
              districts={(districts.data ?? []).map((region) => ({ value: region.code, label: region.name }))}
              categories={(categories.data ?? []).map((category) => ({ value: String(category.id), label: category.name }))}
              regencyCode={regencyCode}
              districtCode={districtCode}
              categoryId={categoryId}
              coverage={coverage}
              showMessages={!noData}
              onRegencyChange={(value) => change({ kab: value, kec: undefined })}
              onDistrictChange={(value) => change({ kec: value })}
              onCategoryChange={(value) => change({ kategori: value })}
            />

            {noData ? (
              <DataRequestPanel label={`${regionName} · ${categoryName}`} coverage={coverage} />
            ) : (
              <>
                <PlaceToolbar
                  search={search}
                  sort={sort}
                  view={view}
                  params={params}
                  activeCount={CHIP_KEYS.filter((key) => params.has(key)).length + (tier ? 1 : 0) + (params.has("q") ? 1 : 0)}
                  exporting={exporter.isPending}
                  canExport={ready && Boolean(firstPage?.total)}
                  onSearch={setSearch}
                  onSort={(value) => change({ sort: value })}
                  onView={(value) => update({ view: value })}
                  onToggle={(key, value) => change({ [key]: params.get(key) === value ? undefined : value })}
                  onReset={() => {
                    setSearch("");
                    change(Object.fromEntries(FILTER_KEYS.map((key) => [key, undefined])));
                  }}
                  onExport={() => exporter.mutate()}
                />
                {exporter.isError && <p className="text-xs text-red-800 dark:text-red-200" role="alert">{exporter.error.message}</p>}
                {ready && firstPage && (
                  <DigitalSummary regionLabel={regionName} summary={firstPage.summary} tier={tier} onTierChange={(value) => change({ tier: value })} />
                )}
                {results()}
              </>
            )}
          </>
        )}
      </div>

      {!isDesktop && (
        <PlaceDetailSheet
          open={Boolean(routeId)}
          place={detail.data}
          loading={detail.isLoading}
          error={detail.isError ? detail.error.message : null}
          watching={Boolean(routeId && watchingId === routeId)}
          onOpenChange={(open) => { if (!open) closeDetail(); }}
          onRetry={() => void detail.refetch()}
          onToggleWatch={() => { if (detail.data) toggleWatch(detail.data); }}
        />
      )}
    </DashboardLayout>
  );
}
