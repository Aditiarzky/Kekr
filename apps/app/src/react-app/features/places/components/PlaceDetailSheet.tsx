import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "../../../components/ui/sheet.js";
import type { PlaceDetail } from "../types/places.js";
import { PlaceDetailContent } from "./PlaceDetailPanel.js";

export function PlaceDetailSheet({
  open,
  place,
  loading,
  error,
  watching,
  onOpenChange,
  onRetry,
  onToggleWatch,
}: {
  open: boolean;
  place: PlaceDetail | undefined;
  loading: boolean;
  error: string | null;
  watching: boolean;
  onOpenChange: (open: boolean) => void;
  onRetry: () => void;
  onToggleWatch: () => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" showCloseButton className="max-h-[88svh] overflow-y-auto rounded-none border-radar-border bg-radar-surface p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] lg:hidden">
        <SheetHeader className="px-0 pb-4 pt-0">
          <SheetTitle>Detail usaha</SheetTitle>
        </SheetHeader>
        {loading && <p className="py-8 text-sm text-radar-muted" role="status">Memuat detail usaha…</p>}
        {error && (
          <div role="alert">
            <p className="text-sm text-red-800 dark:text-red-200">
              {error}
            </p>
            <button type="button" className="mt-3 min-h-11 border border-radar-border px-3 text-xs" onClick={onRetry}>Coba lagi</button>
          </div>
        )}
        {place && (
          <PlaceDetailContent place={place} watching={watching} onToggleWatch={onToggleWatch} />
        )}
      </SheetContent>
    </Sheet>
  );
}
