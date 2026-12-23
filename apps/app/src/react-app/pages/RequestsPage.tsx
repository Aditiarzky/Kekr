import { useEffect, useMemo, useState } from "react";
import { TbAlertTriangle, TbRefresh } from "react-icons/tb";
import { DashboardLayout } from "../features/dashboard/components/DashboardLayout.js";
import { useCreateRequest, useRequestLists } from "../features/requests/hooks/useRequests.js";
import { useRunnerStatus } from "../features/dashboard/hooks/useRunnerStatus.js";
import { useMonitoredRegions } from "../features/regions/hooks/useMonitoredRegions.js";
import {
  useCreateRequestCategory,
  useRequestCategories,
  useRequestCoverage,
  useRequestRegions,
} from "../features/requests/hooks/useRequestCatalog.js";
import {
  Combobox as ShadcnCombobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "../components/ui/combobox.js";
import { Button } from "../components/ui/button.js";
import type { RequestListQuery, RequestStatus } from "../features/requests/types/requests.js";
import { useTransientMutationFeedback } from "../hooks/useTransientFeedback.js";

const statusLabels: Record<RequestStatus, string> = {
  queued: "Menunggu",
  running: "Diproses",
  done: "Selesai",
  failed: "Gagal",
};

type SearchComboboxProps<T> = {
  value: T | undefined;
  onChange: (value: T | undefined) => void;
  options: T[];
  getOptionLabel: (option: T) => string;
  getOptionValue: (option: T) => string | number;
  placeholder?: string;
  emptyMessage?: string;
  showCreateOption?: boolean;
  onCreateOption?: (inputValue: string) => void;
  createOptionLabel?: string;
  disabled?: boolean;
  onSearchChange?: (value: string) => void;
};

function SearchCombobox<T>({
  value,
  onChange,
  options,
  getOptionLabel,
  getOptionValue,
  placeholder = "Pilih...",
  emptyMessage = "Tidak ada data yang cocok",
  showCreateOption = false,
  onCreateOption,
  createOptionLabel = 'Tambah "{value}"',
  disabled = false,
  onSearchChange,
}: SearchComboboxProps<T>) {
  const [inputValue, setInputValue] = useState("");
  const handleInputValueChange = (nextValue: string) => {
    setInputValue(nextValue);
    onSearchChange?.(nextValue);
  };
  const handleValueChange = (nextValue: T | null) => {
    setInputValue("");
    onSearchChange?.("");
    onChange(nextValue ?? undefined);
  };
  const hasCreateOption = showCreateOption && Boolean(inputValue.trim()) && Boolean(onCreateOption);

  return (
    <ShadcnCombobox
      items={options}
      value={value ?? null}
      onValueChange={handleValueChange}
      onInputValueChange={handleInputValueChange}
      itemToStringLabel={getOptionLabel}
      disabled={disabled}
    >
      <ComboboxInput className="w-full" placeholder={placeholder} disabled={disabled} />
      <ComboboxContent>
        <ComboboxList>
          {options.map((option) => (
            <ComboboxItem key={String(getOptionValue(option))} value={option}>
              {getOptionLabel(option)}
            </ComboboxItem>
          ))}
          <ComboboxEmpty>
            {hasCreateOption ? (
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm text-primary hover:bg-accent"
                onClick={() => onCreateOption?.(inputValue.trim())}
              >
                {createOptionLabel.replace("{value}", inputValue.trim())}
              </button>
            ) : (
              emptyMessage
            )}
          </ComboboxEmpty>
        </ComboboxList>
      </ComboboxContent>
    </ShadcnCombobox>
  );
}

export function RequestsPage() {
  const [provinceCode, setProvinceCode] = useState("");
  const [regencyCode, setRegencyCode] = useState("");
  const [districtCode, setDistrictCode] = useState("");
  const [categoryId, setCategoryId] = useState<number | undefined>();
  const [status, setStatus] = useState<RequestStatus | undefined>();
  const [regionFilter, setRegionFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<number | undefined>();
  const [showCategoryDialog, setShowCategoryDialog] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");

  const runnerStatus = useRunnerStatus();
  const monitoredRegions = useMonitoredRegions();
  const districts = useRequestRegions(regencyCode);
  const [categorySearch, setCategorySearch] = useState("");
  const [debouncedCategorySearch, setDebouncedCategorySearch] = useState("");
  useEffect(() => {
    const timeout = window.setTimeout(
      () => setDebouncedCategorySearch(categorySearch),
      250,
    );
    return () => window.clearTimeout(timeout);
  }, [categorySearch]);
  const categories = useRequestCategories(debouncedCategorySearch);
  const createCategory = useCreateRequestCategory();
  const createRequest = useCreateRequest();
  useTransientMutationFeedback(createRequest);
  useTransientMutationFeedback(createCategory);
  const requestQuery: RequestListQuery = useMemo(() => ({
    status,
    region_code: regionFilter || undefined,
    category_id: categoryFilter,
    limit: 20,
  }), [status, regionFilter, categoryFilter]);
  const requests = useRequestLists(requestQuery);
  const coverage = useRequestCoverage(categoryId, regencyCode || districtCode);
  const categoryItems = categories.data ?? [];
  const selectedCategory = categoryItems.find((item) => item.id === categoryId);
  const selectedRegion = districtCode || regencyCode;
  const monitoredItems = monitoredRegions.query.data?.data ?? [];
  const provinceOptions = useMemo(() => {
    const provinces = new Map<string, { code: string; name: string }>();
    for (const region of monitoredItems) {
      if (region.parent_code && region.parent_name) {
        provinces.set(region.parent_code, { code: region.parent_code, name: region.parent_name });
      }
    }
    return [...provinces.values()];
  }, [monitoredItems]);
  const regencyOptions = useMemo(
    () => monitoredItems
      .filter((region) => region.parent_code === provinceCode)
      .map((region) => ({ code: region.code, name: region.name })),
    [monitoredItems, provinceCode],
  );
  const userSelectedRegions = regencyOptions;

  function resetProvince(code: string) {
    setProvinceCode(code);
    setRegencyCode("");
    setDistrictCode("");
  }

  function submitRequest() {
    if (!categoryId || !selectedRegion) return;
    createRequest.mutate(
      districtCode
        ? { category_id: categoryId, region_code: districtCode }
        : { category_id: categoryId, regency_code: regencyCode },
    );
  }

  function submitCategory() {
    const name = newCategoryName.trim();
    if (!name) return;
    createCategory.mutate(name, {
      onSuccess: (category) => {
        setCategoryId(category.id);
        setNewCategoryName("");
        setShowCategoryDialog(false);
      },
    });
  }

  return (
    <DashboardLayout pageTitle="Permintaan data">
      <div className="space-y-5">
        <header className="border-b border-radar-border pb-4">
          <h1 className="text-2xl font-semibold text-radar-ink">Request Data</h1>
          <p className="mt-1 text-sm text-radar-muted">Ajukan kebutuhan data dan pantau prosesnya di satu tempat.</p>
        </header>

        <Summary summary={requests.summary} />
        <RunnerStatusCard query={runnerStatus} />

        <div className="grid items-start gap-5 xl:grid-cols-[22rem_minmax(0,1fr)]">
          <section className="border border-radar-border bg-radar-surface p-4 transition-colors hover:border-radar-primary/50" aria-labelledby="request-form-title">
            <h2 id="request-form-title" className="text-base font-semibold text-radar-ink">Buat Request</h2>
            <p className="mt-1 text-xs leading-5 text-radar-muted">Hanya wilayah pantauan yang bisa dipilih. <a className="underline" href="/dash/regions">Tambah wilayah →</a></p>

            <label className="mt-4 block text-xs font-medium text-radar-ink">Provinsi
              <SearchCombobox<{ code: string; name: string }>
                value={provinceOptions.find((r) => r.code === provinceCode)}
                onChange={(val) => resetProvince(val?.code ?? "")}
                options={provinceOptions}
                getOptionLabel={(r) => r.name}
                getOptionValue={(r) => r.code}
                placeholder="Pilih provinsi"
              />
            </label>
            {categorySearch !== debouncedCategorySearch || categories.isFetching ? (
              <p className="mt-1 text-xs text-radar-muted" role="status">Mencari kategori…</p>
            ) : categories.isError ? (
              <p className="mt-1 text-xs text-red-800 dark:text-red-200" role="alert">
                Kategori gagal dimuat: {categories.error.message}
              </p>
            ) : null}
            <label className="mt-3 block text-xs font-medium text-radar-ink">Kabupaten/Kota
              <SearchCombobox<{ code: string; name: string }>
                value={regencyOptions.find((r) => r.code === regencyCode)}
                onChange={(val) => { setRegencyCode(val?.code ?? ""); setDistrictCode(""); }}
                options={regencyOptions}
                getOptionLabel={(r) => r.name}
                getOptionValue={(r) => r.code}
                placeholder="Pilih kabupaten/kota"
                disabled={!provinceCode}
              />
            </label>
            <label className="mt-3 block text-xs font-medium text-radar-ink">Kecamatan <span className="font-normal text-radar-muted">(opsional)</span>
              <SearchCombobox<{ code: string; name: string }>
                value={districts.data?.find((r) => r.code === districtCode)}
                onChange={(val) => setDistrictCode(val?.code ?? "")}
                options={districts.data ?? []}
                getOptionLabel={(r) => r.name}
                getOptionValue={(r) => r.code}
                placeholder="Semua kecamatan"
                disabled={!regencyCode}
              />
            </label>

            <label className="mt-3 block text-xs font-medium text-radar-ink">Kategori
              <SearchCombobox<{ id: number; name: string; slug: string; freshness_group: string }>
                value={selectedCategory}
                onChange={(val) => setCategoryId(val?.id)}
                options={categoryItems}
                getOptionLabel={(c) => c.name}
                getOptionValue={(c) => c.id.toString()}
                placeholder="Pilih kategori"
                showCreateOption={true}
                onCreateOption={(inputValue) => {
                  createCategory.reset();
                  setNewCategoryName(inputValue);
                  setShowCategoryDialog(true);
                }}
                createOptionLabel={'Tambah kategori "{value}"'}
                onSearchChange={setCategorySearch}
              />
            </label>

            {coverage.data && <CoverageStatus items={coverage.data.items} />}
            {createRequest.error && <p className="mt-3 border border-red-300 bg-red-50 p-2 text-xs text-red-800" role="alert">{createRequest.error.message}</p>}
            {createRequest.isSuccess && (
              <p className="mt-3 border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100" role="status">
                Request berhasil dikirim. Progresnya akan muncul di riwayat.
              </p>
            )}
            <Button
              className="mt-4 w-full tracking-normal normal-case"
              type="button"
              disabled={!categoryId || !selectedRegion || createRequest.isPending}
              onClick={submitRequest}
            >
              {createRequest.isPending ? "Mengirim request…" : "Minta Data"}
            </Button>
            <p className="mt-2 text-[11px] leading-4 text-radar-muted">Request akan mengambil data terbaru dan diproses oleh runner ketika tersedia.</p>
          </section>

          <section className="min-w-0 border border-radar-border bg-radar-surface" aria-labelledby="request-list-title">
            <div className="space-y-3 border-b border-radar-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="request-list-title" className="mr-auto text-base font-semibold text-radar-ink">Riwayat Request Saya</h2>
                <Button
                  variant="outline"
                  size="sm"
                  className="tracking-normal normal-case"
                  type="button"
                  disabled={requests.isFetching}
                  onClick={() => void requests.refetch()}
                >
                  <TbRefresh className={requests.isFetching ? "animate-spin motion-reduce:animate-none" : ""} aria-hidden="true" />
                  {requests.isFetching ? "Memperbarui…" : "Perbarui"}
                </Button>
                {(status || regionFilter || categoryFilter !== undefined) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="tracking-normal normal-case text-radar-primary"
                    type="button"
                    onClick={() => {
                      setStatus(undefined);
                      setRegionFilter("");
                      setCategoryFilter(undefined);
                    }}
                  >
                    Hapus filter
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter status request">
                <span className="mr-1 text-xs font-medium text-radar-muted">Status</span>
                <FilterButton active={!status} onClick={() => setStatus(undefined)}>
                  {`Semua (${requests.summary?.counts.total ?? 0})`}
                </FilterButton>
                {(Object.keys(statusLabels) as RequestStatus[]).map((item) => (
                  <FilterButton
                    key={item}
                    active={status === item}
                    onClick={() => setStatus(item)}
                  >
                    {`${statusLabels[item]} (${requests.summary?.counts[item] ?? 0})`}
                  </FilterButton>
                ))}
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
              <SearchCombobox<{ id: number; slug: string; name: string; count: number }>
                value={categoryFilter ? requests.categories.find((c) => c.id === categoryFilter) : undefined}
                onChange={(val) => setCategoryFilter(val?.id)}
                options={requests.categories}
                getOptionLabel={(c) => `${c.name} (${c.count})`}
                getOptionValue={(c) => c.id.toString()}
                placeholder="Kategori: Semua"
              />
              <SearchCombobox<{ code: string; name: string }>
                value={userSelectedRegions.find((r) => r.code === regionFilter)}
                onChange={(val) => setRegionFilter(val?.code ?? "")}
                options={userSelectedRegions}
                getOptionLabel={(r) => r.name}
                getOptionValue={(r) => r.code}
                placeholder="Wilayah: cari"
              />
              </div>
            </div>
            {requests.isLoading && <p className="p-5 text-sm text-radar-muted">Memuat daftar request…</p>}
            {requests.isError && <p className="p-5 text-sm text-red-700" role="alert">Daftar request gagal dimuat.</p>}
            {!requests.isLoading && !requests.isError && requests.requests.length === 0 && <p className="p-8 text-center text-sm text-radar-muted">Belum ada request sesuai filter.</p>}
            <div className="divide-y divide-radar-border">
              {requests.requests.map((request) => <RequestRow key={request.id} request={request} />)}
            </div>
            {requests.hasNextPage && <button className="m-3 h-9 border border-radar-border px-3 text-xs font-medium text-radar-ink" type="button" onClick={() => requests.fetchNextPage()}>Muat request berikutnya</button>}
          </section>
        </div>
      </div>

      {showCategoryDialog && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation"><section className="w-full max-w-md border border-radar-border bg-radar-surface p-5" role="dialog" aria-modal="true" aria-labelledby="add-category-title"><h2 id="add-category-title" className="text-lg font-semibold text-radar-ink">Tambah kategori</h2><p className="mt-1 text-sm text-radar-muted">Nama akan diperiksa terlebih dahulu sebelum ditambahkan.</p><label className="mt-4 block text-xs font-medium text-radar-ink">Nama kategori<input autoFocus className="mt-1 h-10 w-full border border-radar-border bg-radar-canvas px-3 text-sm" value={newCategoryName} onChange={(event) => { createCategory.reset(); setNewCategoryName(event.target.value); }} onKeyDown={(event) => { if (event.key === "Enter") submitCategory(); }} /></label>{createCategory.error && <p className="mt-3 text-xs text-red-700" role="alert">{createCategory.error.message}</p>}<div className="mt-5 flex justify-end gap-2"><button className="h-9 border border-radar-border px-3 text-sm" type="button" onClick={() => { createCategory.reset(); setShowCategoryDialog(false); }}>Batal</button><button className="h-9 bg-radar-primary px-3 text-sm font-semibold text-white disabled:opacity-50" type="button" disabled={!newCategoryName.trim() || createCategory.isPending} onClick={submitCategory}>{createCategory.isPending ? "Memeriksa…" : "Tambah kategori"}</button></div></section></div>}
    </DashboardLayout>
  );
}

function Summary({ summary }: { summary: ReturnType<typeof useRequestLists>["summary"] }) {
  const stats = summary ? [
    ["Periode kuota", summary.period],
    ["Sisa kuota", summary.quota.unlimited ? "Tidak terbatas" : `${summary.quota.remaining}/${summary.quota.limit}`],
    ["Total request", summary.counts.total],
    ["Menunggu", summary.counts.queued],
    ["Diproses", summary.counts.running],
    ["Selesai", summary.counts.done],
    ["Gagal", summary.counts.failed],
  ] : [];

  return (
    <section className="grid grid-cols-2 border border-radar-border bg-radar-surface sm:grid-cols-4 lg:grid-cols-7">
      {stats.map(([label, value]) => (
        <div key={label} className="border-r border-b border-radar-border p-3 transition-colors hover:bg-radar-canvas">
          <p className="text-[10px] text-radar-muted">{label}</p>
          <p className="mt-1 text-sm font-semibold tabular-nums text-radar-ink">{value}</p>
        </div>
      ))}
    </section>
  );
}

function CoverageStatus({ items }: { items: Array<{ region_code: string; region_name: string; status: string; last_fetched_at: number | null; result_count: number | null }> }) {
  const item = items[0];
  if (!item) return null;
  return <div className="mt-4 border border-radar-border p-3 text-xs"><p className="font-semibold text-radar-ink">Status coverage <span className="ml-1 border border-radar-border px-1.5 py-0.5 font-normal">{item.status}</span></p><p className="mt-1 text-radar-muted">{item.result_count === null ? "Belum ada hasil" : `${item.result_count} data tersedia`}</p></div>;
}

function FilterButton({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      className={`min-h-9 border px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-radar-primary focus-visible:ring-offset-2 ${
        active
          ? "border-radar-primary bg-radar-primary text-white"
          : "border-radar-border text-radar-ink hover:border-radar-primary hover:bg-radar-soft"
      }`}
      type="button"
      onClick={onClick}
      aria-pressed={active}
    >
      {children}
    </button>
  );
}

function RequestRow({ request }: { request: ReturnType<typeof useRequestLists>["requests"][number] }) {
  const statusColor = request.status === "done" ? "bg-emerald-500" : request.status === "running" ? "bg-radar-primary" : request.status === "queued" ? "bg-amber-500" : "bg-red-500";

  return (
    <article className="flex items-start gap-3 p-3 transition-colors hover:bg-radar-canvas">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-radar-ink">
          {request.coverage.category_name} · {request.coverage.region_name}
          <span className={`ml-2 inline-flex items-center gap-1 border px-2 py-0.5 text-[10px] font-medium ${
            request.status === "done"
              ? "border-emerald-700/30 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100"
              : request.status === "failed"
                ? "border-red-700/30 bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-100"
                : request.status === "running"
                  ? "border-radar-primary/30 bg-radar-soft text-radar-primary"
                  : "border-amber-700/30 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100"
          }`}>
            <span className={`${statusColor} size-1.5 shrink-0`} aria-hidden="true" />
            {statusLabels[request.status as RequestStatus] ?? request.status}
          </span>
        </p>
        <p className="mt-1 text-xs text-radar-muted">
          Request #{request.id} · {request.result_count ?? 0} data
        </p>
        {request.error && (
          <span
            className="mt-2 inline-flex size-7 items-center justify-center border border-red-300 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
            role="img"
            aria-label="Request bermasalah"
            title="Request bermasalah"
          >
            <TbAlertTriangle aria-hidden="true" className="size-4" />
          </span>
        )}
      </div>
      <span className="text-xs text-radar-muted">
        {request.finished_at ? new Date(request.finished_at * 1000).toLocaleDateString("id-ID") : "—"}
      </span>
    </article>
  );
}

function RunnerStatusCard({ query }: { query: ReturnType<typeof useRunnerStatus> }) {
  return (
    <section className="border border-radar-border bg-radar-surface" aria-labelledby="runner-status-title">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-radar-border px-4 py-3">
        <div>
          <h2 id="runner-status-title" className="text-sm font-semibold text-radar-ink">Status Runner</h2>
          <p className="mt-0.5 text-xs text-radar-muted">Pembaruan otomatis setiap 30 detik.</p>
        </div>
        <Button
          variant="outline"
          size="sm"
          className="tracking-normal normal-case"
          type="button"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
        >
          <TbRefresh className={query.isFetching ? "animate-spin motion-reduce:animate-none" : ""} aria-hidden="true" />
          {query.isFetching ? "Memperbarui…" : "Perbarui"}
        </Button>
      </div>
      {query.isLoading && (
        <p className="px-4 py-3 text-sm text-radar-muted" role="status">Memuat status runner…</p>
      )}
      {query.isError && (
        <p className="px-4 py-3 text-sm text-red-800 dark:text-red-200" role="alert">
          {query.error.message || "Status runner gagal dimuat."}
        </p>
      )}
      {query.data?.runners.length === 0 && (
        <p className="px-4 py-3 text-sm text-radar-muted">Belum ada runner terdaftar.</p>
      )}
      {query.data && query.data.runners.length > 0 && (
        <ul className="divide-y divide-radar-border" aria-live="polite">
          {query.data.runners.map((runner) => (
            <li key={runner.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`size-2 shrink-0 ${runner.status === "online" ? "bg-emerald-600" : "bg-radar-muted"}`}
                  aria-hidden="true"
                />
                <span className="truncate text-sm font-medium text-radar-ink">{runner.id}</span>
                <span className={`text-xs font-semibold ${runner.status === "online" ? "text-emerald-800 dark:text-emerald-300" : "text-radar-muted"}`}>
                  {runner.status === "online" ? "Online" : "Offline"}
                </span>
              </div>
              <p className="text-xs tabular-nums text-radar-muted">
                Terakhir terlihat: {runner.last_seen_at === null
                  ? "Belum pernah"
                  : new Intl.DateTimeFormat("id-ID", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(runner.last_seen_at * 1000))}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
