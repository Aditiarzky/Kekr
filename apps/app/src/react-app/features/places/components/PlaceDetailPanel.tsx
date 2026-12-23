import { cn } from "cn";
import { Button, buttonVariants } from "../../../components/ui/button.js";
import { useState, type ReactNode } from "react";
import {
  TbCheck, TbCircleHalf2, TbCopy, TbExternalLink, TbEye, TbEyeFilled, TbFileText,
  TbMap2, TbPhone, TbX,
} from "react-icons/tb";
import type { PlaceDetail } from "../types/places.js";
import {
  breakdownText, formatDate, formatRating, hasCoordinates, MATCH_LABELS, mapsUrl,
  safeUrl, scoreHint, tierLabel, WEBSITE_LABELS,
} from "../utils/format.js";
import { subtleText, Tag, linkButtonClass } from "./Tag.js";

function Field({ label, children, onCopy }: { label: string; children: ReactNode; onCopy?: () => void }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)_auto] items-start gap-2 py-2">
      <dt className={`text-xs leading-5 ${subtleText}`}>{label}</dt>
      <dd className="min-w-0 break-words text-sm leading-5 text-radar-ink">{children}</dd>
      {onCopy ? (
        <button type="button" aria-label={`Salin ${label.toLowerCase()}`} title="Salin" onClick={onCopy} className="-my-3 flex size-11 cursor-pointer items-center justify-center text-radar-primary hover:bg-radar-soft focus-visible:outline-2 focus-visible:outline-radar-primary">
          <TbCopy aria-hidden="true" />
        </button>
      ) : <span />}
    </div>
  );
}

export function PlaceDetailContent({
  place,
  watching,
  onToggleWatch,
}: {
  place: PlaceDetail;
  watching: boolean;
  onToggleWatch: () => void;
}) {
  const [copied, setCopied] = useState("");
  const website = safeUrl(place.website_raw);
  const hint = scoreHint(place);

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(`${label} disalin.`);
    } catch {
      setCopied(`${label} gagal disalin.`);
    }
  }

  return (
    <div className="min-w-0 space-y-5 p-4">
      <header>
        <h2 className="text-lg font-semibold leading-6 text-radar-ink">{place.title}</h2>
        <p className={`mt-1 text-xs ${subtleText}`}>
          {place.category_raw ?? "Tanpa kategori"} · ★ {formatRating(place.review_rating)} dari {place.review_count} ulasan
        </p>
        {place.region_match !== "matched" && <p className="mt-1.5"><Tag tone="warn">{MATCH_LABELS[place.region_match]}</Tag></p>}

        <div className="mt-3 flex flex-wrap gap-2">
          {place.phone && (
            <a className={cn(buttonVariants({ size: "sm" }), "max-lg:min-h-11")} href={`tel:${place.phone.replace(/[^\d+]/g, "")}`}>
              <TbPhone aria-hidden="true" /> Telepon
            </a>
          )}
          <a className={linkButtonClass} href={mapsUrl(place)} target="_blank" rel="noreferrer"><TbMap2 aria-hidden="true" /> Google Maps</a>
          <a className={linkButtonClass} href={`/dash/businesses/${place.id}/report`} target="_blank" rel="noreferrer"><TbFileText aria-hidden="true" /> Laporan PDF</a>
          <Button variant="outline" size="sm" type="button" className="bg-card max-lg:min-h-11 " disabled={watching} aria-pressed={place.is_watched} onClick={onToggleWatch}>
            {place.is_watched ? <TbEyeFilled aria-hidden="true" /> : <TbEye aria-hidden="true" />}
            {watching ? "Memproses…" : place.is_watched ? "Dipantau" : "Pantau"}
          </Button>
        </div>
      </header>

      <section aria-label="Kehadiran digital">
        <div className="flex items-baseline gap-2">
          <span className="text-3xl font-semibold tabular-nums text-radar-ink">{place.digital_score}%</span>
          <Tag tone="soft">{tierLabel(place.digital_tier)}</Tag>
        </div>
        <div className="mt-2 h-1.5 bg-radar-soft" role="progressbar" aria-label="Skor kehadiran digital" aria-valuenow={place.digital_score} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-radar-primary" style={{ width: `${place.digital_score}%` }} />
        </div>
        {hint && <p className={`mt-2 text-xs ${subtleText}`}>{hint}.</p>}
        <ul className="mt-3 grid gap-x-6 sm:grid-cols-2">
          {place.digital_breakdown.map((item) => {
            const full = item.points === item.max;
            const Icon = full ? TbCheck : item.points === 0 ? TbX : TbCircleHalf2;
            // breakdownText: "✓ Label: 10/10 (catatan)"
            const [name, rest = ""] = breakdownText(place, item).slice(2).split(": ");
            const note = rest.replace(/^\d+\/\d+\s*/, "");
            return (
              <li key={item.key} className="flex items-start gap-2 border-b border-radar-border py-1.5 text-xs leading-5">
                <Icon aria-hidden="true" className={`mt-1 size-3.5 shrink-0 ${full ? "text-radar-success" : item.points === 0 ? "text-red-700 dark:text-red-300" : "text-amber-600"}`} />
                <span className="min-w-0 flex-1 text-radar-ink">{name} <span className={subtleText}>{note}</span></span>
                <span className="shrink-0 tabular-nums text-radar-ink">{item.points}/{item.max}</span>
              </li>
            );
          })}
        </ul>
        {place.website_type !== "website" && place.has_thumbnail && place.has_hours && (
          <p className="mt-3 border-l-2 border-radar-primary bg-radar-soft px-3 py-2 text-xs leading-5 text-radar-ink">
            Belum punya website, tetapi profilnya cukup lengkap. Layak diprioritaskan sebagai calon klien.
          </p>
        )}
      </section>

      <dl className="divide-y divide-radar-border border-y border-radar-border">
        <Field label="Alamat" onCopy={place.address ? () => void copy("Alamat", place.address!) : undefined}>
          {place.address ?? "Belum tersedia"}
        </Field>
        <Field label="Telepon" onCopy={place.phone ? () => void copy("Telepon", place.phone!) : undefined}>
          {place.phone ?? "Tidak ada"}
        </Field>
        <Field label="Website">
          {website ? (
            <a className="break-all text-radar-primary underline underline-offset-4" href={website} target="_blank" rel="noreferrer">
              {website} <TbExternalLink aria-hidden="true" className="inline" />
            </a>
          ) : (place.website_raw ?? WEBSITE_LABELS[place.website_type])}
        </Field>
        <Field label="Koordinat" onCopy={hasCoordinates(place) ? () => void copy("Koordinat", `${place.latitude}, ${place.longitude}`) : undefined}>
          {hasCoordinates(place) ? `${place.latitude}, ${place.longitude}` : "Belum tersedia"}
        </Field>
        <Field label="Ulasan terakhir">{formatDate(place.last_review_at)}</Field>
        <Field label="Diperbarui">{formatDate(place.last_fetched_at)} <span className={subtleText}>(ditemukan {formatDate(place.first_seen_at)})</span></Field>
      </dl>
      <p className={`min-h-4 text-xs ${subtleText}`} role="status">{copied}</p>
    </div>
  );
}
