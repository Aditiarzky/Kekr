import { TbExternalLink, TbEye, TbStar } from "react-icons/tb";
import { Button } from "../../../components/ui/button.js";
import type { PlaceItem } from "../types/places.js";

const dateFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
});

const matchLabels = {
  matched: "Cocok",
  review: "Perlu tinjau",
  unmatched: "Tidak cocok",
} as const;

export function PlaceListSection({
  places,
  loading,
  fetchingMore,
  error,
  hasNextPage,
  selectedId,
  watchingId,
  onOpen,
  onRetry,
  onLoadMore,
  onToggleWatch,
}: {
  places: PlaceItem[];
  loading: boolean;
  fetchingMore: boolean;
  error: unknown;
  hasNextPage: boolean;
  selectedId: number | undefined;
  watchingId: number | undefined;
  onOpen: (place: PlaceItem) => void;
  onRetry: () => void;
  onLoadMore: () => void;
  onToggleWatch: (place: PlaceItem) => void;
}) {
  if (loading) {
    return <p className="p-8 text-center text-sm text-radar-muted" role="status">Memuat daftar usaha…</p>;
  }

  if (error) {
    return (
      <div className="p-8 text-center" role="alert">
        <p className="text-sm text-red-800 dark:text-red-200">Daftar usaha gagal dimuat.</p>
        <Button type="button" variant="outline" size="sm" className="mt-3 min-h-11 tracking-normal normal-case" onClick={onRetry}>
          Coba lagi
        </Button>
      </div>
    );
  }

  if (places.length === 0) {
    return (
      <div className="px-5 py-12 text-center">
        <p className="text-sm font-semibold text-radar-ink">Belum ada usaha ditemukan</p>
        <p className="mt-1 text-xs leading-5 text-radar-muted">
          Ubah wilayah, kategori, atau filter kehadiran untuk melihat hasil lain.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="divide-y divide-radar-border md:hidden">
        {places.map((place) => (
          <article key={place.id} className={`p-4 ${selectedId === place.id ? "bg-radar-soft" : "active:bg-radar-canvas"}`}>
            <button type="button" className="w-full text-left" onClick={() => onOpen(place)}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-radar-ink">{place.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs leading-5 text-radar-muted">{place.address ?? "Alamat belum tersedia"}</p>
                </div>
                {place.review_rating !== null && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold tabular-nums text-radar-ink">
                    <TbStar aria-hidden="true" className="size-3.5" />
                    {place.review_rating.toFixed(1)}
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-radar-muted">
                <span>{matchLabels[place.region_match]}</span>
                <span>·</span>
                <span>{place.website_type === "none" ? "Tanpa website" : place.website_type}</span>
                {place.last_fetched_at > 0 && (
                  <>
                    <span>·</span>
                    <span>{dateFormat.format(new Date(place.last_fetched_at * 1000))}</span>
                  </>
                )}
              </div>
            </button>
            <Button
              type="button"
              variant={place.is_watched ? "secondary" : "outline"}
              size="sm"
              className="mt-3 min-h-11 w-full tracking-normal normal-case"
              disabled={watchingId === place.id}
              onClick={() => onToggleWatch(place)}
            >
              {watchingId === place.id ? "Memproses…" : place.is_watched ? "Berhenti pantau" : "Pantau usaha"}
            </Button>
          </article>
        ))}
      </div>

      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <thead>
            <tr className="border-b border-radar-border text-[11px] uppercase text-radar-muted">
              <th className="px-4 py-3 font-semibold">Usaha</th>
              <th className="px-4 py-3 font-semibold">Wilayah</th>
              <th className="px-4 py-3 font-semibold">Kehadiran</th>
              <th className="px-4 py-3 font-semibold">Pembaruan</th>
              <th className="px-4 py-3 text-right font-semibold">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-radar-border">
            {places.map((place) => (
              <tr key={place.id} className={`transition-colors ${selectedId === place.id ? "bg-radar-soft" : "hover:bg-radar-canvas"}`}>
                <td className="max-w-[280px] px-4 py-3">
                  <button type="button" className="w-full text-left" onClick={() => onOpen(place)}>
                    <p className="truncate text-sm font-semibold text-radar-ink">{place.title}</p>
                    <p className="mt-1 truncate text-xs text-radar-muted">{place.address ?? "Alamat belum tersedia"}</p>
                  </button>
                </td>
                <td className="px-4 py-3">
                  <p className="text-xs font-medium text-radar-ink">{matchLabels[place.region_match]}</p>
                  {place.review_rating !== null && (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-radar-muted">
                      <TbStar aria-hidden="true" />
                      {place.review_rating.toFixed(1)} · {place.review_count} ulasan
                    </p>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-radar-muted">
                  {place.website_type === "none" ? "Tanpa website" : place.website_type}
                </td>
                <td className="px-4 py-3 text-xs tabular-nums text-radar-muted">
                  {place.last_fetched_at > 0 ? dateFormat.format(new Date(place.last_fetched_at * 1000)) : "Belum tersedia"}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    {place.website_raw && (
                      <Button type="button" variant="ghost" size="icon-sm" className="min-h-11 min-w-11" render={<a href={place.website_raw} target="_blank" rel="noreferrer" />} aria-label={`Buka website ${place.title}`}>
                        <TbExternalLink aria-hidden="true" />
                      </Button>
                    )}
                    <Button type="button" variant="ghost" size="icon-sm" className="min-h-11 min-w-11" aria-label={`Lihat detail ${place.title}`} onClick={() => onOpen(place)}>
                      <TbEye aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      variant={place.is_watched ? "secondary" : "outline"}
                      size="sm"
                      className="min-h-11 tracking-normal normal-case"
                      disabled={watchingId === place.id}
                      onClick={() => onToggleWatch(place)}
                    >
                      {watchingId === place.id ? "Memproses…" : place.is_watched ? "Berhenti" : "Pantau"}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {hasNextPage && (
        <div className="border-t border-radar-border p-3 text-center">
          <Button type="button" variant="outline" size="sm" className="min-h-11 tracking-normal normal-case" disabled={fetchingMore} onClick={onLoadMore}>
            {fetchingMore ? "Memuat…" : "Muat lebih banyak"}
          </Button>
        </div>
      )}
    </div>
  );
}
