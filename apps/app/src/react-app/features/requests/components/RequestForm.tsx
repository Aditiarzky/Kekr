import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AppCombobox } from "../../../components/app-combobox.js";
import { AppField } from "../../../components/app-field.js";
import {
  AppSelect,
  type SelectOption,
} from "../../../components/app-select.js";
import { Badge } from "../../../components/ui/badge.js";
import { Button } from "../../../components/ui/button.js";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../../../components/ui/card.js";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "../../../components/ui/dialog.js";
import { Input } from "../../../components/ui/input.js";
import { useTransientMutationFeedback } from "../../../hooks/useTransientFeedback.js";
import { useMonitoredRegions } from "../../regions/hooks/useMonitoredRegions.js";
import {
  useCreateRequestCategory,
  useRequestCategories,
  useRequestCoverage,
  useRequestRegions,
} from "../hooks/useRequestCatalog.js";
import { useCreateRequest } from "../hooks/useRequests.js";
import type { RequestSummary } from "../types/requests.js";
import { TbQuestionMark } from "react-icons/tb";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../../../components/ui/popover.js";

const COVERAGE = {
  none: { label: "Belum pernah diambil", variant: "outline" },
  fresh: { label: "Masih segar", variant: "success" },
  stale: { label: "Perlu diperbarui", variant: "warning" },
  queued: { label: "Menunggu antrean", variant: "info" },
  running: { label: "Sedang diproses", variant: "info" },
  failed: { label: "Gagal sebelumnya", variant: "destructive" },
} as const;

export function RequestForm({
  quota,
}: {
  quota: RequestSummary["quota"] | undefined;
}) {
  const [provinceCode, setProvinceCode] = useState("");
  const [regencyCode, setRegencyCode] = useState("");
  const [districtCode, setDistrictCode] = useState("");
  // Objek kategori disimpan utuh agar tidak hilang saat hasil pencarian berganti.
  const [category, setCategory] = useState<SelectOption | null>(null);
  const [newCategory, setNewCategory] = useState<string | null>(null);

  const monitored = useMonitoredRegions().query.data?.data ?? [];
  const provinces = [
    ...new Map(
      monitored.flatMap((region) =>
        region.parent_code && region.parent_name
          ? [
              [
                region.parent_code,
                { value: region.parent_code, label: region.parent_name },
              ] as const,
            ]
          : [],
      ),
    ).values(),
  ];
  // Bila hanya ada satu provinsi, tidak perlu dipilih manual.
  const province =
    provinceCode || (provinces.length === 1 ? provinces[0]!.value : "");
  const regencies = monitored
    .filter((region) => region.parent_code === province)
    .map((region) => ({ value: region.code, label: region.name }));
  const districts = useRequestRegions(regencyCode || undefined);
  const districtOptions = regencyCode
    ? (districts.data ?? []).map((region) => ({
        value: region.code,
        label: region.name,
      }))
    : [];

  const categories = useRequestCategories();
  const categoryOptions = (categories.data ?? []).map((item) => ({
    value: String(item.id),
    label: item.name,
  }));
  const createCategory = useCreateRequestCategory();
  const createRequest = useCreateRequest();
  useTransientMutationFeedback(createRequest);
  useTransientMutationFeedback(createCategory);

  const categoryId = category ? Number(category.value) : undefined;
  const coverage = useRequestCoverage(
    categoryId,
    districtCode || regencyCode || undefined,
  );
  const items = coverage.data?.items ?? [];
  const counts = Object.entries(COVERAGE)
    .map(([status, meta]) => ({
      ...meta,
      count: items.filter((item) => item.status === status).length,
    }))
    .filter((entry) => entry.count > 0);
  const results = items.reduce(
    (total, item) => total + (item.result_count ?? 0),
    0,
  );
  const ready = Boolean(categoryId && regencyCode);

  useEffect(
    () => createRequest.reset(),
    [categoryId, regencyCode, districtCode],
  );

  function submitCategory() {
    const name = newCategory?.trim();
    if (!name || createCategory.isPending) return;
    createCategory.mutate(name, {
      onSuccess: (created) => {
        setCategory({ value: String(created.id), label: created.name });
        setNewCategory(null);
      },
    });
  }

  return (
    <Card aria-label="Buat request">
      <CardHeader>
        <CardTitle>Buat request</CardTitle>
        {quota && (
          <span className="text-xs tabular-nums flex items-center gap-1 text-radar-ink/70">
            {quota.unlimited
              ? "Kuota tidak terbatas"
              : `Sisa ${quota.remaining} dari ${quota.limit}`}
            <Popover>
              <PopoverContent align="end">
                <p className="text-sm text-radar-ink/70">
                  Kuota request yang tersedia pada bulan ini.
                </p>
              </PopoverContent>
              <PopoverTrigger className="flex h-5 cursor-help w-5 items-center justify-center hover:bg-radar-ink/10 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2">
                <TbQuestionMark />
              </PopoverTrigger>
            </Popover>
          </span>
        )}
      </CardHeader>
      {quota && !quota.unlimited && quota.limit ? (
        <div className="h-1 bg-muted" aria-hidden="true">
          <div
            className="h-full bg-primary"
            style={{
              width: `${Math.min(100, ((quota.remaining ?? 0) / quota.limit) * 100)}%`,
            }}
          />
        </div>
      ) : null}
      <CardContent className="space-y-3">
        <AppField label="Provinsi">
          <AppSelect
            aria-label="Provinsi"
            placeholder="Pilih provinsi"
            value={province}
            options={provinces}
            onChange={(value) => {
              setProvinceCode(value);
              setRegencyCode("");
              setDistrictCode("");
            }}
          />
        </AppField>
        <AppField label="Kabupaten/kota">
          <AppSelect
            aria-label="Kabupaten/kota"
            placeholder="Pilih kabupaten/kota"
            value={regencyCode}
            options={regencies}
            disabled={!province}
            onChange={(value) => {
              setRegencyCode(value);
              setDistrictCode("");
            }}
          />
        </AppField>
        <AppField label="Kecamatan" hint="(opsional)">
          <AppSelect
            aria-label="Kecamatan"
            value={districtCode}
            disabled={!regencyCode}
            onChange={setDistrictCode}
            options={[
              { value: "", label: "Semua kecamatan" },
              ...districtOptions,
            ]}
          />
        </AppField>
        <AppField label="Kategori">
          <AppCombobox
            aria-label="Kategori"
            placeholder="Cari atau tambah kategori"
            value={category}
            onChange={setCategory}
            options={categoryOptions}
            onCreate={setNewCategory}
            createLabel={(name) => `Tambah kategori "${name}"`}
          />
        </AppField>
        {categories.isError && (
          <p className="text-xs text-red-800 dark:text-red-200" role="alert">
            Kategori gagal dimuat.
          </p>
        )}
        <p className="text-xs text-radar-ink/70">
          Hanya wilayah pantauan yang tampil.{" "}
          <Link
            className="text-primary underline underline-offset-4"
            to="/dash/regions"
          >
            Kelola wilayah
          </Link>
        </p>

        {ready && counts.length > 0 && (
          <div className="space-y-2 border border-border p-3" role="status">
            <p className="text-xs font-medium">
              Status data · {results} usaha tersedia
            </p>
            <div className="flex flex-wrap gap-1.5">
              {counts.map((entry) => (
                <Badge key={entry.label} variant={entry.variant}>
                  {entry.label}
                  {items.length > 1 ? ` · ${entry.count} kecamatan` : ""}
                </Badge>
              ))}
            </div>
          </div>
        )}
        {createRequest.error && (
          <p className="text-xs text-red-800 dark:text-red-200" role="alert">
            {createRequest.error.message}
          </p>
        )}
        {createRequest.isSuccess && (
          <p className="text-xs text-radar-success" role="status">
            Request terkirim. Progresnya muncul di riwayat.
          </p>
        )}
        <Button
          type="button"
          className="w-full max-lg:min-h-11"
          disabled={!ready || createRequest.isPending}
          onClick={() =>
            createRequest.mutate(
              districtCode
                ? { category_id: categoryId!, region_code: districtCode }
                : { category_id: categoryId!, regency_code: regencyCode },
            )
          }
        >
          {createRequest.isPending ? "Mengirim…" : "Minta data"}
        </Button>
      </CardContent>

      <Dialog
        open={newCategory !== null}
        onOpenChange={(open) => {
          if (!open) setNewCategory(null);
        }}
      >
        <DialogContent>
          <div>
            <DialogTitle>Tambah kategori</DialogTitle>
            <DialogDescription>
              Nama diperiksa terlebih dahulu sebelum ditambahkan.
            </DialogDescription>
          </div>
          <AppField label="Nama kategori">
            <Input
              autoFocus
              aria-label="Nama kategori"
              value={newCategory ?? ""}
              onChange={(event) => setNewCategory(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") submitCategory();
              }}
            />
          </AppField>
          {createCategory.error && (
            <p className="text-xs text-red-800 dark:text-red-200" role="alert">
              {createCategory.error.message}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setNewCategory(null)}
            >
              Batal
            </Button>
            <Button
              type="button"
              disabled={!newCategory?.trim() || createCategory.isPending}
              onClick={submitCategory}
            >
              {createCategory.isPending ? "Memeriksa…" : "Tambah"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
