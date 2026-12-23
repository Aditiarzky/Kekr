import { TbRefresh } from "react-icons/tb";
import { Link } from "react-router-dom";
import { AppSelect } from "../../../components/app-select.js";
import { Badge } from "../../../components/ui/badge.js";
import { Button, buttonVariants } from "../../../components/ui/button.js";
import { Card, CardHeader, CardTitle } from "../../../components/ui/card.js";
import { Skeleton } from "../../../components/ui/skeleton.js";
import { ToggleGroup, ToggleGroupItem } from "../../../components/ui/toggle-group.js";
import { useMonitoredRegions } from "../../regions/hooks/useMonitoredRegions.js";
import type { useRequestLists } from "../hooks/useRequests.js";
import type { ListRequestsUserItem, RequestStatus } from "../types/requests.js";

const STATUS = {
  queued: { label: "Menunggu", variant: "warning" },
  running: { label: "Diproses", variant: "info" },
  done: { label: "Selesai", variant: "success" },
  failed: { label: "Gagal", variant: "destructive" },
} as const;

export type HistoryFilter = { status?: RequestStatus; regionCode: string; categoryId?: number };

export function RequestHistory({
  requests, filter, onFilter,
}: {
  requests: ReturnType<typeof useRequestLists>;
  filter: HistoryFilter;
  onFilter: (filter: HistoryFilter) => void;
}) {
  const monitored = useMonitoredRegions().query.data?.data ?? [];
  const counts = requests.summary?.counts;
  const filtered = Boolean(filter.status || filter.regionCode || filter.categoryId);

  return (
    <Card aria-label="Riwayat request">
      <CardHeader>
        <CardTitle>Riwayat request</CardTitle>
        <Button type="button" variant="ghost" size="sm" className="max-lg:min-h-11" disabled={requests.isFetching} onClick={() => void requests.refetch()}>
          <TbRefresh aria-hidden="true" className={requests.isFetching ? "animate-spin motion-reduce:animate-none" : ""} />
          Perbarui
        </Button>
      </CardHeader>

      <div className="space-y-2 border-b border-border p-3">
        <ToggleGroup
          aria-label="Filter status"
          value={[filter.status ?? "all"]}
          onValueChange={(next) => next[0] && onFilter({ ...filter, status: next[0] === "all" ? undefined : (next[0] as RequestStatus) })}
        >
          <ToggleGroupItem value="all">Semua · {counts?.total ?? 0}</ToggleGroupItem>
          {(Object.keys(STATUS) as RequestStatus[]).map((status) => (
            <ToggleGroupItem key={status} value={status}>{STATUS[status].label} · {counts?.[status] ?? 0}</ToggleGroupItem>
          ))}
        </ToggleGroup>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <AppSelect aria-label="Filter kategori" className="sm:w-60" value={filter.categoryId ? String(filter.categoryId) : ""}
            onChange={(value) => onFilter({ ...filter, categoryId: Number(value) || undefined })}
            options={[{ value: "", label: "Semua kategori" }, ...requests.categories.map((item) => ({ value: String(item.id), label: `${item.name} (${item.count})` }))]} />
          <AppSelect aria-label="Filter wilayah" className="sm:w-60" value={filter.regionCode}
            onChange={(value) => onFilter({ ...filter, regionCode: value })}
            options={[{ value: "", label: "Semua wilayah" }, ...monitored.map((region) => ({ value: region.code, label: region.name }))]} />
          {filtered && (
            <Button type="button" variant="link" size="sm" onClick={() => onFilter({ regionCode: "" })}>Reset filter</Button>
          )}
        </div>
      </div>

      {requests.isLoading && (
        <div className="space-y-3 p-4" role="status" aria-label="Memuat daftar request">
          <Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" />
        </div>
      )}
      {requests.isError && <p className="p-5 text-sm text-red-800 dark:text-red-200" role="alert">Daftar request gagal dimuat.</p>}
      {!requests.isLoading && !requests.isError && requests.requests.length === 0 && (
        <p className="p-10 text-center text-sm text-radar-ink/70">
          {filtered ? "Tidak ada request sesuai filter." : "Belum ada request. Buat yang pertama lewat formulir."}
        </p>
      )}
      <ul className="divide-y divide-border">
        {requests.requests.map((request) => <RequestRow key={request.id} request={request} />)}
      </ul>
      {requests.hasNextPage && (
        <div className="border-t border-border p-3 text-center">
          <Button type="button" variant="outline" size="sm" className="max-lg:min-h-11" disabled={requests.isFetching} onClick={() => void requests.fetchNextPage()}>
            {requests.isFetching ? "Memuat…" : "Muat lebih banyak"}
          </Button>
        </div>
      )}
    </Card>
  );
}

function businessesLink({ coverage }: ListRequestsUserItem) {
  const params = new URLSearchParams({ kab: coverage.regency_code, kategori: String(coverage.category_id) });
  if (coverage.region_code !== coverage.regency_code) params.set("kec", coverage.region_code);
  return `/dash/businesses?${params}`;
}

function RequestRow({ request }: { request: ListRequestsUserItem }) {
  const status = STATUS[request.status as RequestStatus];
  const time = request.finished_at ?? request.created_at;

  return (
    <li className="flex flex-col gap-2 px-4 py-3 hover:bg-radar-canvas sm:flex-row sm:items-center sm:gap-4">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-radar-ink">{request.coverage.category_name} · {request.coverage.region_name}</p>
        <p className="mt-0.5 text-xs text-radar-ink/70">
          #{request.id} · {new Date(time * 1000).toLocaleDateString("id-ID", { dateStyle: "medium" })}
          {request.status === "done" && ` · ${request.result_count ?? 0} usaha`}
        </p>
        {request.error && <p className="mt-1 text-xs text-red-800 dark:text-red-200">{request.error}</p>}
      </div>
      <div className="flex shrink-0 items-center justify-between gap-3">
        <Badge variant={status?.variant ?? "outline"}>{status?.label ?? request.status}</Badge>
        <span className="flex w-28 justify-end">
          {request.status === "done" && (
            <Link className={buttonVariants({ variant: "outline", size: "sm", className: "max-lg:min-h-11" })} to={businessesLink(request)}>Lihat data</Link>
          )}
        </span>
      </div>
    </li>
  );
}
