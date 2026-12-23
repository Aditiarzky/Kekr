import { Button } from "../components/ui/button.js";
import { useParams } from "react-router-dom";

import { usePlaceDetail } from "../features/places/hooks/usePlaces.js";
import { breakdownText, formatDate, formatRating, tierLabel, WEBSITE_LABELS } from "../features/places/utils/format.js";

export function PlaceReportPage() {
  const { id } = useParams();
  const { data: place, isLoading, isError } = usePlaceDetail(Number(id) || undefined);

  if (isLoading) return <p className="p-8 text-sm" role="status">Memuat laporan…</p>;
  if (isError || !place) return <p className="p-8 text-sm" role="alert">Laporan gagal dimuat.</p>;

  const rows = [
    ["Kategori", place.category_raw ?? "Belum tersedia"],
    ["Alamat", place.address ?? "Belum tersedia"],
    ["Telepon", place.phone ?? "Tidak ada"],
    ["Website", place.website_raw ?? "Tidak ada"],
    ["Jenis kehadiran", WEBSITE_LABELS[place.website_type]],
    ["Rating", `${formatRating(place.review_rating)} dari ${place.review_count} ulasan`],
    ["Data diperbarui", formatDate(place.last_fetched_at)],
  ];

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-6 text-radar-ink print:p-0">
      <Button variant="outline" type="button" className="bg-card max-lg:min-h-11 ` print:hidden`" onClick={() => window.print()}>
        Cetak / simpan PDF
      </Button>
      <header>
        <p className="text-xs text-radar-muted">Laporan kehadiran digital</p>
        <h1 className="text-2xl font-semibold">{place.title}</h1>
      </header>
      <dl className="divide-y divide-radar-border border-y border-radar-border text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="grid grid-cols-[10rem_1fr] gap-3 py-2">
            <dt className="text-radar-muted">{label}</dt>
            <dd className="break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <section>
        <h2 className="text-base font-semibold">Skor {place.digital_score}% ({tierLabel(place.digital_tier)})</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {place.digital_breakdown.map((item) => <li key={item.key}>{breakdownText(place, item)}</li>)}
        </ul>
      </section>
    </main>
  );
}
