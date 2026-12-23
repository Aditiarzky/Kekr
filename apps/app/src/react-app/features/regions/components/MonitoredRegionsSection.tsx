import { useState } from "react";
import { TbStar, TbTrash } from "react-icons/tb";
import { Badge } from "../../../components/ui/badge.js";
import { Button } from "../../../components/ui/button.js";
import { Card, CardHeader, CardTitle } from "../../../components/ui/card.js";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "../../../components/ui/dialog.js";
import { Skeleton } from "../../../components/ui/skeleton.js";
import type { useMonitoredRegions } from "../hooks/useMonitoredRegions.js";
import type { MonitoredRegion } from "../services/regions.api.js";

export function MonitoredRegionsSection({
  state, items, activeRegionCode, onSelect, onRemoved,
}: {
  state: ReturnType<typeof useMonitoredRegions>;
  items: MonitoredRegion[];
  activeRegionCode: string;
  onSelect: (region: MonitoredRegion) => void;
  onRemoved: (code: string) => void;
}) {
  const [removing, setRemoving] = useState<MonitoredRegion | null>(null);

  return (
    <Card aria-label="Wilayah saya">
      <CardHeader>
        <CardTitle>Wilayah saya</CardTitle>
        <span className="text-xs tabular-nums text-radar-ink/70">{items.length} dari {state.max} slot</span>
      </CardHeader>
      <div className="h-1 bg-muted" aria-hidden="true">
        <div className="h-full bg-primary" style={{ width: `${(items.length / state.max) * 100}%` }} />
      </div>

      {state.query.isLoading && (
        <div className="space-y-3 p-4" role="status" aria-label="Memuat wilayah">
          <Skeleton className="h-9 w-full" /><Skeleton className="h-9 w-full" />
        </div>
      )}
      {state.query.isError && (
        <div className="p-4 text-sm text-red-800 dark:text-red-200" role="alert">
          Wilayah gagal dimuat.
          <Button type="button" variant="link" size="sm" onClick={() => void state.query.refetch()}>Coba lagi</Button>
        </div>
      )}
      {!state.query.isLoading && !state.query.isError && items.length === 0 && (
        <p className="p-6 text-center text-sm text-radar-ink/70">Belum ada wilayah. Pilih satu di peta untuk memulai.</p>
      )}

      <ul className="max-h-[34rem] divide-y divide-border overflow-y-auto">
        {items.map((item) => (
          <li key={item.code} className={`flex items-center gap-1 pr-2 ${activeRegionCode === item.code ? "bg-muted" : "hover:bg-radar-canvas"}`}>
            <button
              type="button"
              className="min-h-14 min-w-0 flex-1 cursor-pointer px-4 py-2 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-radar-primary"
              onClick={() => onSelect(item)}
            >
              <span className="block truncate text-sm font-semibold text-radar-ink">{item.name}</span>
              <span className="mt-0.5 flex items-center gap-2 text-xs text-radar-ink/70">
                {item.code}
                {item.is_default && <Badge variant="soft">Default</Badge>}
              </span>
            </button>
            {!item.is_default && (
              <Button type="button" variant="ghost" size="icon" className="max-lg:size-11" disabled={state.setDefault.isPending} aria-label={`Jadikan ${item.name} default`} title="Jadikan default" onClick={() => state.setDefault.mutate(item.code)}>
                <TbStar aria-hidden="true" />
              </Button>
            )}
            <Button type="button" variant="ghost" size="icon" className="text-destructive max-lg:size-11" aria-label={`Hapus ${item.name}`} title="Hapus" onClick={() => setRemoving(item)}>
              <TbTrash aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>

      <Dialog open={Boolean(removing)} onOpenChange={(open) => { if (!open) setRemoving(null); }}>
        <DialogContent>
          <div>
            <DialogTitle>Hapus wilayah pantauan?</DialogTitle>
            <DialogDescription>{removing?.name} akan dihapus dari daftar Anda.</DialogDescription>
          </div>
          {state.remove.error && <p className="text-xs text-red-800 dark:text-red-200" role="alert">{state.remove.error.message}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRemoving(null)}>Batal</Button>
            <Button
              type="button"
              variant="destructive"
              disabled={state.remove.isPending}
              onClick={() => removing && state.remove.mutate(removing.code, {
                onSuccess: () => { onRemoved(removing.code); setRemoving(null); },
              })}
            >
              {state.remove.isPending ? "Menghapus…" : "Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
