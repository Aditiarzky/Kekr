import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DashboardLayout } from "../features/dashboard/components/DashboardLayout.js";
import { useMonitoredRegions } from "../features/regions/hooks/useMonitoredRegions.js";
import { suggestRegionFromGeolocation } from "../features/regions/services/geolocation.js";
import { getGeolocationErrorMessage } from "../features/regions/services/geolocation-error.js";
import { api } from "../lib/api.js";

type CatalogRegion = { code: string; name: string; kind: string | null };

export function RegionsPage() {
  const state = useMonitoredRegions();
  const [regionCode, setRegionCode] = useState("");
  const [suggestion, setSuggestion] = useState<{ code: string; name: string } | null>(null);
  const [showSuggestionConfirmation, setShowSuggestionConfirmation] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const regionsQuery = useQuery({
    queryKey: ["catalog", "regions", "level-2"],
    queryFn: () => api.get<{ ok: boolean; data: CatalogRegion[] }>("/api/regions", { level: "2" }),
  });

  async function suggest() {
    setGeoError(null);
    try {
      const result = await suggestRegionFromGeolocation();
      if (!result) {
        setSuggestion(null);
        setGeoError("Lokasi tidak dapat dipetakan ke tepat satu kabupaten/kota. Pilih wilayah secara manual.");
        return;
      }
      setSuggestion(result);
      setShowSuggestionConfirmation(true);
    } catch (error) {
      const message = getGeolocationErrorMessage(error);
      console.error("[regions] Saran lokasi gagal digunakan", {
        error,
        message,
        stack: error instanceof Error ? error.stack : undefined,
      });
      setGeoError(message);
    }
  }

  const items = state.query.data?.data ?? [];
  const catalogRegions = regionsQuery.data?.data ?? [];
  const selectedSuggestion = suggestion && catalogRegions.some((item) => item.code === suggestion.code);
  const canConfirmSuggestion = Boolean(suggestion && selectedSuggestion && items.length < state.max);

  return (
    <DashboardLayout pageTitle="Wilayah pantauan">
      <div className="mx-auto max-w-4xl space-y-6">
        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-radar-secondary">Personalisasi</p>
          <h1 className="mt-2 text-3xl font-semibold text-radar-primary">Wilayah pantauan</h1>
          <p className="mt-2 text-sm leading-6 text-radar-muted">Pilih kabupaten/kota yang ingin dipantau. Maksimal 15 wilayah.</p>
        </header>

        <section className="rounded-xl border border-radar-border bg-radar-surface p-5">
          <div className="flex flex-wrap items-end gap-3">
            <label className="min-w-64 flex-1 text-sm font-medium text-radar-ink">
              Tambah kabupaten/kota
              <select className="mt-2 h-10 w-full rounded-lg border border-radar-border bg-radar-canvas px-3" value={regionCode} onChange={(event) => setRegionCode(event.target.value)}>
                <option value="">Pilih wilayah</option>
                {(regionsQuery.data?.data ?? []).map((region) => <option key={region.code} value={region.code}>{region.name} ({region.code})</option>)}
              </select>
            </label>
            <button className="h-10 rounded-lg bg-radar-primary px-4 text-sm font-semibold text-white disabled:opacity-50" disabled={!regionCode || state.add.isPending || items.length >= state.max} onClick={() => state.add.mutate(regionCode)}>
              {state.add.isPending ? "Menambahkan…" : "Tambah"}
            </button>
            <button className="h-10 rounded-lg border border-radar-border px-4 text-sm font-semibold text-radar-ink" type="button" onClick={suggest}>
              Gunakan lokasi saya sebagai saran
            </button>
          </div>
          {suggestion && selectedSuggestion && <p className="mt-3 text-sm text-radar-ink">Saran lokasi tersedia: <strong>{suggestion.name}</strong> ({suggestion.code}).</p>}
          {geoError && <p className="mt-3 text-sm text-red-700" role="alert">{geoError}</p>}
          {state.add.error && <p className="mt-3 text-sm text-red-700" role="alert">Wilayah gagal ditambahkan.</p>}
        </section>

        {showSuggestionConfirmation && suggestion && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation">
            <section className="w-full max-w-md rounded-xl border border-radar-border bg-radar-surface p-6 shadow-xl" role="dialog" aria-modal="true" aria-labelledby="location-suggestion-title">
              <h2 id="location-suggestion-title" className="text-lg font-semibold text-radar-ink">Konfirmasi saran wilayah</h2>
              <p className="mt-2 text-sm leading-6 text-radar-muted">Lokasi Anda berada di sekitar wilayah berikut. Simpan sebagai wilayah pantauan?</p>
              <p className="mt-4 rounded-lg bg-radar-soft px-4 py-3 font-semibold text-radar-primary">{suggestion.name} <span className="font-normal">({suggestion.code})</span></p>
              {!canConfirmSuggestion && <p className="mt-3 text-sm text-red-700">Wilayah pantauan sudah mencapai batas 15.</p>}
              {state.add.error && <p className="mt-3 text-sm text-red-700" role="alert">Saran wilayah gagal disimpan.</p>}
              <div className="mt-5 flex justify-end gap-2">
                <button className="rounded-lg border border-radar-border px-4 py-2 text-sm font-semibold" type="button" onClick={() => setShowSuggestionConfirmation(false)}>Batal</button>
                <button className="rounded-lg bg-radar-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-50" type="button" disabled={!canConfirmSuggestion || state.add.isPending} onClick={() => state.add.mutate(suggestion.code, { onSuccess: () => { setShowSuggestionConfirmation(false); setRegionCode(""); } })}>{state.add.isPending ? "Menyimpan…" : "Simpan wilayah"}</button>
              </div>
            </section>
          </div>
        )}

        <section className="rounded-xl border border-radar-border bg-radar-surface">
          <div className="flex items-center justify-between border-b border-radar-border px-5 py-4">
            <h2 className="font-semibold text-radar-ink">Wilayah saya</h2>
            <span className="text-sm text-radar-muted">{items.length}/{state.max}</span>
          </div>
          {state.query.isLoading && <p className="p-5 text-sm text-radar-muted">Memuat wilayah…</p>}
          {!state.query.isLoading && items.length === 0 && <p className="p-5 text-sm text-radar-muted">Belum ada wilayah pantauan.</p>}
          <ul className="divide-y divide-radar-border">
            {items.map((item) => (
              <li key={item.code} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div><p className="font-medium text-radar-ink">{item.name}</p><p className="text-xs text-radar-muted">{item.code} · {item.kind ?? "wilayah"}{item.is_default ? " · Default" : ""}</p></div>
                <div className="flex gap-2">
                  {!item.is_default && <button className="rounded-md border border-radar-border px-3 py-2 text-xs font-semibold" onClick={() => state.setDefault.mutate(item.code)}>Jadikan default</button>}
                  <button className="rounded-md border border-red-200 px-3 py-2 text-xs font-semibold text-red-700" onClick={() => { if (window.confirm(`Hapus ${item.name} dari wilayah pantauan?`)) state.remove.mutate(item.code); }}>Hapus</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </DashboardLayout>
  );
}
