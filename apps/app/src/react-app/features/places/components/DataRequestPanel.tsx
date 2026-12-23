import { Button } from "../../../components/ui/button.js";
import { TbMap } from "react-icons/tb";
import { Link } from "react-router-dom";

import type { CoverageState } from "../hooks/useCoverageState.js";

export function DataRequestPanel({
  label,
  coverage,
}: {
  label: string;
  coverage: CoverageState;
}) {
  const { status, request, quota, runnerOffline, jobId, cost } = coverage;
  const busy = status === "queued" || status === "running";
  const exhausted = quota && !quota.unlimited && quota.remaining !== null && quota.remaining < Math.max(cost, 1);

  const title = busy
    ? "Data sedang dikumpulkan"
    : status === "failed" ? "Pengumpulan data gagal"
    : status === "fresh" || status === "stale" ? "Selesai, tidak ada usaha ditemukan"
    : "Belum ada data usaha";

  return (
    <section className="border border-dashed border-radar-border bg-radar-surface px-5 py-12 text-center" role="status">
      <div aria-hidden="true" className="mx-auto mb-4 flex h-20 w-32 items-center justify-center bg-radar-soft text-radar-muted">
        <TbMap className="size-8" />
      </div>
      <h2 className="text-sm font-semibold text-radar-ink">{title}</h2>
      <p className="mt-2 text-xs text-radar-muted">
        {busy ? `${label} sedang diproses. Status diperiksa otomatis.`
          : status === "none" ? `${label} belum pernah dikumpulkan.`
          : label}
      </p>
      {quota && (
        <p className="mt-2 text-xs text-radar-muted">
          Kuota request: {quota.unlimited ? "tidak terbatas" : `${quota.remaining} dari ${quota.limit} tersisa`}
          {runnerOffline ? ". Runner offline" : ""}
        </p>
      )}

      {status !== "fresh" && (
        <Button variant="default"
          type="button"
          className="max-lg:min-h-11 `  mt-4`"
          disabled={busy || request.isPending || Boolean(exhausted)}
          onClick={coverage.send}
        >
          {request.isPending ? "Mengirim…"
            : busy ? `Permintaan sudah ada${jobId ? ` (#${jobId})` : ""} · ${status === "running" ? "Running" : "Queued"}`
            : status === "failed" ? "Coba lagi"
            : `Minta data sekarang${cost > 1 ? ` (${cost} kuota)` : ""}`}
        </Button>
      )}

      {exhausted && (
        <p className="mt-3 text-xs text-red-800 dark:text-red-200">
          Kuota tidak cukup ({quota.used}/{quota.limit} terpakai). Tunggu periode berikutnya atau hubungi admin.
        </p>
      )}
      <CoverageMessages coverage={coverage} />
      {status === "failed" && coverage.jobError && (
        <p className="mt-3 text-xs text-red-800 dark:text-red-200">{coverage.jobError}</p>
      )}
      <p className="mt-4">
        <Link className="text-xs text-radar-primary underline underline-offset-4" to="/dash/requests">Lihat di Riwayat Request</Link>
      </p>
    </section>
  );
}

export function CoverageMessages({ coverage }: { coverage: CoverageState }) {
  const { request, runnerOffline, acceptedId, status } = coverage;
  return (
    <>
      {request.isSuccess && acceptedId && (
        <p className="mt-3 text-xs text-radar-ink" role="status">
          Request #{acceptedId} diterima. <Link className="underline" to="/dash/requests">Lihat di Riwayat Request</Link>
        </p>
      )}
      {request.isError && (
        <p className="mt-3 text-xs text-red-800 dark:text-red-200" role="alert">{request.error.message}</p>
      )}
      {runnerOffline && (status === "queued" || request.isSuccess) && (
        <p className="mt-2 text-xs text-radar-muted">Runner sedang offline. Request menunggu antrean sampai runner online.</p>
      )}
    </>
  );
}
