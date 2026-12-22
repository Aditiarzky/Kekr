import { Button } from "../../../components/ui/button.js";
import type { useMonitoredRegions } from "../hooks/useMonitoredRegions.js";

export function LocationSuggestionDialog({
  open,
  suggestion,
  canConfirm,
  state,
  onClose,
  onConfirm,
}: {
  open: boolean;
  suggestion: { code: string; name: string } | null;
  canConfirm: boolean;
  state: ReturnType<typeof useMonitoredRegions>;
  onClose: () => void;
  onConfirm: (code: string) => void;
}) {
  if (!open || !suggestion) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="presentation">
      <section
        className="w-full max-w-md border-t border-radar-border bg-radar-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-lg sm:border"
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-suggestion-title"
      >
        <h2 id="location-suggestion-title" className="text-lg font-semibold text-radar-ink">
          Konfirmasi saran wilayah
        </h2>
        <p className="mt-2 text-sm leading-6 text-radar-muted">
          Lokasi Anda dipetakan ke satu wilayah. Konfirmasi sebelum wilayah ditambahkan.
        </p>
        <p className="mt-4 border border-radar-border bg-radar-soft px-4 py-3 font-semibold text-radar-primary">
          {suggestion.name}{" "}
          <span className="font-normal text-radar-muted">({suggestion.code})</span>
        </p>
        {!canConfirm && (
          <p className="mt-3 text-sm text-red-700">
            Wilayah sudah dipantau atau kapasitas 15 wilayah sudah penuh.
          </p>
        )}
        {state.add.error && (
          <p className="mt-3 text-sm text-red-800 dark:text-red-200" role="alert">
            Saran wilayah gagal disimpan. {state.add.error.message}
          </p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" className="min-h-11 tracking-normal normal-case" onClick={onClose}>
            Batal
          </Button>
          <Button
            type="button"
            className="min-h-11 tracking-normal normal-case"
            disabled={!canConfirm || state.add.isPending}
            onClick={() => onConfirm(suggestion.code)}
          >
            {state.add.isPending ? "Menyimpan…" : "Simpan"}
          </Button>
        </div>
      </section>
    </div>
  );
}
