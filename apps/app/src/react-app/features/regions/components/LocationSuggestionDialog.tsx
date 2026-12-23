import { Button } from "../../../components/ui/button.js";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "../../../components/ui/dialog.js";
import type { useMonitoredRegions } from "../hooks/useMonitoredRegions.js";

export function LocationSuggestionDialog({
  suggestion, canConfirm, state, onClose, onConfirm,
}: {
  suggestion: { code: string; name: string } | null;
  canConfirm: boolean;
  state: ReturnType<typeof useMonitoredRegions>;
  onClose: () => void;
  onConfirm: (code: string) => void;
}) {
  return (
    <Dialog open={Boolean(suggestion)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent>
        <div>
          <DialogTitle>Tambah wilayah ini?</DialogTitle>
          <DialogDescription>Lokasi Anda dipetakan ke wilayah berikut.</DialogDescription>
        </div>
        <p className="border border-border bg-muted px-3 py-2 font-semibold text-primary">
          {suggestion?.name} <span className="font-normal text-radar-ink/70">({suggestion?.code})</span>
        </p>
        {!canConfirm && <p className="text-xs text-red-800 dark:text-red-200">Wilayah sudah dipantau atau slot sudah penuh.</p>}
        {state.add.error && <p className="text-xs text-red-800 dark:text-red-200" role="alert">Gagal disimpan. {state.add.error.message}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
          <Button type="button" disabled={!canConfirm || state.add.isPending} onClick={() => suggestion && onConfirm(suggestion.code)}>
            {state.add.isPending ? "Menyimpan…" : "Simpan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
