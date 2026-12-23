import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { useRunnerStatus } from "../../dashboard/hooks/useRunnerStatus.js";
import { useCreateRequest, useRequestLists } from "../../requests/hooks/useRequests.js";
import { getRequestCoverage } from "../../requests/services/requests.api.js";
import { placeKeys } from "./usePlaces.js";

export type CoverageStatus = "unknown" | "none" | "fresh" | "stale" | "queued" | "running" | "failed";

export function useCoverageState(categoryId: number | undefined, regencyCode: string, districtCode: string) {
  const queryClient = useQueryClient();
  const regionCode = districtCode || regencyCode;
  const enabled = Boolean(categoryId && regionCode);

  const query = useQuery({
    queryKey: ["requests", "coverage", categoryId ?? null, regionCode || null],
    queryFn: () => getRequestCoverage(categoryId!, regionCode),
    enabled,
    refetchInterval: (state) =>
      state.state.data?.items.some((item) => item.status === "queued" || item.status === "running")
        ? 5_000
        : false,
  });
  const items = query.data?.items ?? [];
  const has = (value: string) => items.some((item) => item.status === value);
  const status: CoverageStatus = !items.length ? "unknown"
    : has("running") ? "running"
    : has("queued") ? "queued"
    : has("failed") ? "failed"
    : items.every((item) => item.status === "none") ? "none"
    : has("stale") || has("none") ? "stale"
    : "fresh";

  // Satu kecamatan yang belum segar memakai satu kuota.
  const cost = items.filter((item) => ["none", "stale", "failed"].includes(item.status)).length;
  const fetched = items.flatMap((item) => (item.last_fetched_at ? [item.last_fetched_at] : []));
  const updatedAt = fetched.length ? Math.min(...fetched) : null;

  const history = useRequestLists({ category_id: categoryId, region_code: districtCode || undefined });
  const mine = history.requests.find((item) =>
    item.coverage.category_id === categoryId &&
    (districtCode ? item.coverage.region_code === districtCode : item.coverage.regency_code === regencyCode));

  const runners = useRunnerStatus();
  const runnerOffline = Boolean(runners.data) && !runners.data!.runners.some((runner) => runner.status === "online");

  const request = useCreateRequest();
  const accepted = request.data as { data?: { requests?: { job: { id: number } | null }[] } } | undefined;
  const acceptedId = accepted?.data?.requests?.find((item) => item.job)?.job?.id;

  // Muat ulang daftar usaha begitu pengumpulan selesai.
  const wasBusy = useRef(false);
  const busy = status === "queued" || status === "running";
  useEffect(() => {
    if (wasBusy.current && !busy) {
      void queryClient.invalidateQueries({ queryKey: placeKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["requests", "list"] });
    }
    wasBusy.current = busy;
  }, [busy, queryClient]);

  // Pesan hasil kirim tidak boleh terbawa ke wilayah atau kategori lain.
  useEffect(() => request.reset(), [categoryId, regionCode]);

  return {
    status,
    updatedAt,
    cost,
    request,
    acceptedId,
    runnerOffline,
    jobId: mine?.id,
    jobError: mine?.status === "failed" ? mine.error : null,
    quota: history.summary?.quota,
    isError: query.isError,
    send: () => {
      if (!categoryId || request.isPending) return;
      request.mutate(districtCode
        ? { category_id: categoryId, region_code: districtCode }
        : { category_id: categoryId, regency_code: regencyCode });
    },
  };
}

export type CoverageState = ReturnType<typeof useCoverageState>;
