import { TbExternalLink, TbMapPin, TbPhone, TbStar, TbWorld } from "react-icons/tb";
import { Button } from "../../../components/ui/button.js";
import type { PlaceDetail } from "../types/places.js";

const dateTimeFormat = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function PlaceDetailContent({
  place,
  watching,
  onToggleWatch,
}: {
  place: PlaceDetail;
  watching: boolean;
  onToggleWatch: () => void;
}) {
  return (
    <div className="min-w-0">
      {place.thumbnail_url && (
        <img
          src={place.thumbnail_url}
          alt=""
          className="mb-4 h-44 w-full object-cover"
        />
      )}
      <div className="space-y-4">
        <div>
          <p className="text-xs text-radar-muted">{place.category_raw ?? "Kategori belum tersedia"}</p>
          <h2 className="mt-1 text-xl font-semibold text-radar-ink">{place.title}</h2>
          <div className="mt-2 flex flex-wrap gap-2 text-xs text-radar-muted">
            {place.review_rating !== null && (
              <span className="inline-flex items-center gap-1 text-radar-ink">
                <TbStar aria-hidden="true" />
                {place.review_rating.toFixed(1)} · {place.review_count} ulasan
              </span>
            )}
            <span>{place.region_match === "matched" ? "Wilayah cocok" : place.region_match === "review" ? "Perlu tinjau" : "Wilayah tidak cocok"}</span>
          </div>
        </div>

        <dl className="grid gap-3 border-y border-radar-border py-4 text-sm">
          <div className="flex gap-3">
            <TbMapPin className="mt-0.5 size-4 shrink-0 text-radar-primary" aria-hidden="true" />
            <div>
              <dt className="text-xs text-radar-muted">Alamat</dt>
              <dd className="mt-0.5 leading-6 text-radar-ink">{place.address ?? "Belum tersedia"}</dd>
            </div>
          </div>
          {place.phone && (
            <div className="flex gap-3">
              <TbPhone className="mt-0.5 size-4 shrink-0 text-radar-primary" aria-hidden="true" />
              <div>
                <dt className="text-xs text-radar-muted">Telepon</dt>
                <dd className="mt-0.5 text-radar-ink">{place.phone}</dd>
              </div>
            </div>
          )}
          {place.website_raw && (
            <div className="flex gap-3">
              <TbWorld className="mt-0.5 size-4 shrink-0 text-radar-primary" aria-hidden="true" />
              <div className="min-w-0">
                <dt className="text-xs text-radar-muted">Website / kehadiran digital</dt>
                <dd className="mt-0.5 truncate">
                  <a className="text-radar-primary underline underline-offset-4" href={place.website_raw} target="_blank" rel="noreferrer">
                    {place.website_raw}
                  </a>
                </dd>
              </div>
            </div>
          )}
        </dl>

        <div>
          <p className="text-xs font-semibold text-radar-ink">Cakupan data</p>
          {place.coverages.length === 0 ? (
            <p className="mt-2 text-xs text-radar-muted">Belum ada cakupan terkait.</p>
          ) : (
            <ul className="mt-2 divide-y divide-radar-border border-y border-radar-border">
              {place.coverages.map((coverage) => (
                <li key={`${coverage.category_id}-${coverage.region_code}`} className="py-2">
                  <p className="text-xs font-medium text-radar-ink">{coverage.category_name} · {coverage.region_name}</p>
                  <p className="mt-0.5 text-[11px] text-radar-muted">
                    {coverage.result_count ?? 0} hasil · {coverage.last_fetched_at ? dateTimeFormat.format(new Date(coverage.last_fetched_at * 1000)) : "Belum pernah diperbarui"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <p className="text-[11px] leading-5 text-radar-muted">
          Terakhir diperbarui {place.last_fetched_at > 0 ? dateTimeFormat.format(new Date(place.last_fetched_at * 1000)) : "belum tersedia"}.
          Data ditampilkan berdasarkan informasi publik yang tersedia.
        </p>

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant={place.is_watched ? "secondary" : "outline"}
            className="min-h-11 tracking-normal normal-case"
            disabled={watching}
            onClick={onToggleWatch}
          >
            {watching ? "Memproses…" : place.is_watched ? "Berhenti pantau" : "Pantau usaha"}
          </Button>
          {place.website_raw ? (
            <Button
              type="button"
              variant="outline"
              className="min-h-11 tracking-normal normal-case"
              render={<a href={place.website_raw} target="_blank" rel="noreferrer" />}
            >
              <TbExternalLink aria-hidden="true" />
              Buka website
            </Button>
          ) : (
            <Button type="button" variant="outline" className="min-h-11 tracking-normal normal-case" disabled>
              Tidak ada website
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
