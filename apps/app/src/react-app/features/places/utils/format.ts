import type { DigitalBreakdownItem, DigitalTier, PlaceItem, PlaceWebsiteType } from "../types/places.js";

export const TIERS: { value: DigitalTier; label: string; range: string; bar: string }[] = [
  { value: "untouched", label: "Belum terjamah", range: "0–24%", bar: "bg-radar-border" },
  { value: "basic", label: "Dasar", range: "25–49%", bar: "bg-radar-secondary" },
  { value: "growing", label: "Berkembang", range: "50–74%", bar: "bg-radar-muted" },
  { value: "mature", label: "Mapan", range: "75–100%", bar: "bg-radar-primary" },
];

export const tierLabel = (tier: DigitalTier) => TIERS.find((item) => item.value === tier)!.label;

export const WEBSITE_LABELS: Record<PlaceWebsiteType, string> = {
  none: "Tanpa website",
  website: "Punya website",
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  whatsapp: "WhatsApp",
  linkinbio: "Link-in-bio",
  marketplace: "Marketplace",
  other: "Tautan lain",
};

export const MATCH_LABELS = {
  matched: "Lokasi cocok",
  review: "Lokasi perlu tinjau",
  unmatched: "Lokasi belum pasti",
} as const;

const dateFormat = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" });
export const formatDate = (epoch: number | null) =>
  epoch ? dateFormat.format(new Date(epoch * 1000)) : "Belum tersedia";

export const formatRating = (rating: number | null) =>
  rating === null ? "—" : rating.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// Nilai website berasal dari scraping, jadi hanya tautan http(s) yang boleh diklik.
export const safeUrl = (value: string | null) =>
  value && /^https?:\/\//i.test(value) ? value : null;

export const hasCoordinates = (
  place: PlaceItem,
): place is PlaceItem & { latitude: number; longitude: number } =>
  place.latitude !== null && place.longitude !== null;

export const mapsUrl = (place: PlaceItem) => {
  const query = hasCoordinates(place)
    ? `${place.latitude},${place.longitude}`
    : `${place.title} ${place.address ?? ""}`;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}&query_place_id=${encodeURIComponent(place.place_id)}`;
};

const BREAKDOWN_LABELS: Record<DigitalBreakdownItem["key"], string> = {
  website: "Website",
  photo: "Foto",
  hours: "Jam operasional",
  about: "Tentang",
  phone: "Telepon",
  reviews: "Jumlah ulasan",
  rating: "Rating",
  active: "Ulasan aktif 12 bulan",
};

export function breakdownText(place: PlaceItem, item: DigitalBreakdownItem) {
  const note =
    item.key === "website" ? ` (${WEBSITE_LABELS[place.website_type].toLowerCase()})`
    : item.key === "reviews" ? ` (${place.review_count} ulasan)`
    : item.key === "rating" ? ` (${formatRating(place.review_rating)})`
    : item.key === "active" && place.last_review_at ? ` (terakhir ${formatDate(place.last_review_at)})`
    : "";
  const mark = item.points === item.max ? "✓" : item.points === 0 ? "✗" : "◐";
  return `${mark} ${BREAKDOWN_LABELS[item.key]}: ${item.points}/${item.max}${note}`;
}

export function scoreHint(place: PlaceItem) {
  const gain = 30 - (place.digital_breakdown.find((item) => item.key === "website")?.points ?? 0);
  const next = [25, 50, 75].find((limit) => place.digital_score < limit);
  if (!next || gain === 0 || place.digital_score + gain < next) return null;
  const label = next === 75 ? "Mapan" : next === 50 ? "Berkembang" : "Dasar";
  return `Naik ke ${label} (≥ ${next}%) bila punya website`;
}
