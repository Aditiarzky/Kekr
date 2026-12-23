import { Button } from "../../../components/ui/button.js";
import { useEffect, useRef } from "react";
import { TbAlertTriangle, TbEye, TbEyeFilled, TbStarFilled } from "react-icons/tb";
import type { PlaceItem } from "../types/places.js";
import { formatRating, MATCH_LABELS, tierLabel, WEBSITE_LABELS } from "../utils/format.js";
import { subtleText, Tag } from "./Tag.js";

export function Thumbnail({ place }: { place: PlaceItem }) {
  return place.thumbnail_url ? (
    <img src={place.thumbnail_url} alt="" loading="lazy" referrerPolicy="no-referrer" className="size-12 shrink-0 object-cover" />
  ) : (
    <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center bg-radar-soft text-base font-semibold text-radar-primary">
      {place.title.trim().charAt(0).toUpperCase()}
    </span>
  );
}

export function PlaceList({
  places,
  total,
  selectedId,
  watchingId,
  hasNextPage,
  fetchingMore,
  refreshing,
  onSelect,
  onLoadMore,
  onToggleWatch,
}: {
  places: PlaceItem[];
  total: number;
  selectedId: number | undefined;
  watchingId: number | undefined;
  hasNextPage: boolean;
  fetchingMore: boolean;
  refreshing: boolean;
  onSelect: (id: number) => void;
  onLoadMore: () => void;
  onToggleWatch: (place: PlaceItem) => void;
}) {
  const sentinel = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasNextPage || fetchingMore) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) onLoadMore();
    }, { rootMargin: "200px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, fetchingMore, onLoadMore]);

  // Pin yang diklik di peta harus terlihat di daftar, tanpa menggeser halaman.
  useEffect(() => {
    const list = scroller.current;
    const item = list?.querySelector<HTMLElement>('[aria-current="true"]')?.parentElement;
    if (!list || !item) return;
    const top = item.offsetTop - list.offsetTop;
    if (top < list.scrollTop || top + item.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTo({ top, behavior: "smooth" });
    }
  }, [selectedId]);

  return (
    <section className="flex min-h-0 min-w-0 flex-col" aria-label="Daftar usaha" aria-busy={refreshing}>
      <p className={`shrink-0 border-b border-radar-border px-4 py-2 text-xs ${subtleText}`} role="status">
        {refreshing ? "Memperbarui hasil…" : `${places.length} dari ${total} usaha`}
      </p>
      <ol ref={scroller} className={`min-h-0 flex-1 divide-y divide-radar-border lg:overflow-y-auto ${refreshing ? "opacity-60" : ""}`}>
        {places.map((place, index) => {
          const selected = selectedId === place.id;
          return (
            <li key={place.id} className={`relative ${selected ? "bg-radar-soft shadow-[inset_3px_0_0_var(--color-radar-primary)]" : "hover:bg-radar-canvas"}`}>
              <button
                type="button"
                aria-current={selected}
                onClick={() => onSelect(place.id)}
                className="flex w-full cursor-pointer gap-3 p-3 pl-4 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-radar-primary"
              >
                <Thumbnail place={place} />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-sm font-semibold leading-5 text-radar-ink">{index + 1}. {place.title}</span>
                  <span className={`mt-0.5 flex min-w-0 items-center gap-1 text-xs ${subtleText}`}>
                    <TbStarFilled aria-hidden="true" className="size-3 shrink-0 text-amber-500" />
                    <span className="shrink-0 tabular-nums">{formatRating(place.review_rating)} ({place.review_count})</span>
                    <span className="truncate">· {place.borough_raw ?? place.category_raw}</span>
                  </span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-1 pr-10">
                    <Tag tone={place.website_type === "none" ? "soft" : "plain"}>{WEBSITE_LABELS[place.website_type]}</Tag>
                    {place.region_match !== "matched" && (
                      <Tag tone="warn">
                        <TbAlertTriangle aria-hidden="true" className="mr-1 inline size-3" />
                        {MATCH_LABELS[place.region_match]}
                      </Tag>
                    )}
                  </span>
                </span>
                <span className="w-16 shrink-0 text-right">
                  <span className="block text-lg font-semibold leading-5 tabular-nums text-radar-ink">{place.digital_score}%</span>
                  <span className={`block text-[11px] leading-4 ${subtleText}`}>{tierLabel(place.digital_tier)}</span>
                </span>
              </button>
              <button
                type="button"
                className={`absolute bottom-1 right-2 flex size-11 cursor-pointer items-center justify-center hover:text-radar-primary focus-visible:outline-2 focus-visible:outline-radar-primary disabled:opacity-50 ${place.is_watched ? "text-radar-primary" : subtleText}`}
                disabled={watchingId === place.id}
                aria-pressed={place.is_watched}
                aria-label={`Pantau ${place.title}`}
                title={place.is_watched ? "Berhenti pantau" : "Pantau usaha"}
                onClick={() => onToggleWatch(place)}
              >
                {place.is_watched
                  ? <TbEyeFilled aria-hidden="true" className="size-4" />
                  : <TbEye aria-hidden="true" className="size-4" />}
              </button>
            </li>
          );
        })}
        {hasNextPage && (
          <li className="p-3 text-center">
            <div ref={sentinel} />
            <Button variant="outline" type="button" className="bg-card max-lg:min-h-11 " disabled={fetchingMore} onClick={onLoadMore}>
              {fetchingMore ? "Memuat…" : "Muat lebih banyak"}
            </Button>
          </li>
        )}
      </ol>
    </section>
  );
}
