import { Button } from "../../../components/ui/button.js";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import { TbFocus2, TbMinus, TbPlus } from "react-icons/tb";
import type { DigitalTier, PlaceItem } from "../types/places.js";
import { formatRating, hasCoordinates, tierLabel, WEBSITE_LABELS } from "../utils/format.js";


// Tingkat dibedakan lewat tepi pin, bukan warna saja.
const TIER_BORDER: Record<DigitalTier, string> = {
  untouched: "2px dashed",
  basic: "1px solid",
  growing: "3px solid",
  mature: "4px double",
};
const CLUSTER_BELOW_ZOOM = 14;

function pinIcon(label: string, border: string, selected: boolean) {
  return L.divIcon({
    className: "",
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<span style="display:flex;width:30px;height:30px;align-items:center;justify-content:center;border:${border} #2f2324;background:#fffdfb;color:#2f2324;font:600 12px sans-serif;${selected ? "box-shadow:0 0 0 2px #fffdfb,0 0 0 5px #3d1014;" : ""}">${label}</span>`,
  });
}

function popupContent(place: PlaceItem, index: number, onDetail: () => void) {
  const root = document.createElement("div");
  const line = (text: string, bold = false) => {
    const node = document.createElement("div");
    node.textContent = text;
    if (bold) node.style.fontWeight = "600";
    root.appendChild(node);
  };
  line(`${index + 1}. ${place.title}`, true);
  line(`${place.category_raw ?? "Tanpa kategori"} · ★ ${formatRating(place.review_rating)} (${place.review_count})`);
  line(`${WEBSITE_LABELS[place.website_type]} · Digital ${place.digital_score}% · ${tierLabel(place.digital_tier)}`);
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Lihat detail";
  button.style.cssText = "margin-top:6px;border:1px solid #2f2324;padding:4px 8px;cursor:pointer";
  button.addEventListener("click", onDetail);
  root.appendChild(button);
  return root;
}

export function PlaceMap({
  places,
  selectedId,
  onSelect,
  onDetail,
  showPopup,
  className = "",
}: {
  places: PlaceItem[];
  selectedId: number | undefined;
  onSelect: (id: number) => void;
  onDetail: (id: number) => void;
  showPopup: boolean;
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const fittedKey = useRef("");
  const [zoom, setZoom] = useState(5);
  const handlers = useRef({ onSelect, onDetail });
  handlers.current = { onSelect, onDetail };

  const located = places.filter(hasCoordinates);

  function fit() {
    if (!map.current || located.length === 0) return;
    map.current.fitBounds(
      L.latLngBounds(located.map((place) => [place.latitude, place.longitude])),
      { paddingTopLeft: [40, 80], paddingBottomRight: [40, 40], maxZoom: 16 },
    );
  }

  useEffect(() => {
    const instance = L.map(container.current!, { zoomControl: false }).setView([-2.5, 118], 5);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(instance);
    layer.current = L.layerGroup().addTo(instance);
    instance.on("zoomend", () => setZoom(instance.getZoom()));
    const resize = new ResizeObserver(() => instance.invalidateSize());
    resize.observe(container.current!);
    map.current = instance;
    return () => {
      resize.disconnect();
      instance.remove();
      map.current = null;
      fittedKey.current = "";
    };
  }, []);

  // Pusatkan ulang hanya bila hasil berganti, bukan saat halaman berikutnya dimuat.
  const firstKey = located.slice(0, 20).map((place) => place.id).join(",");
  useEffect(() => {
    if (!firstKey || fittedKey.current === firstKey) return;
    fittedKey.current = firstKey;
    fit();
  }, [firstKey]);

  useEffect(() => {
    const instance = map.current;
    const group = layer.current;
    if (!instance || !group) return;
    group.clearLayers();

    const cells = new Map<string, { place: (typeof located)[number]; index: number }[]>();
    places.forEach((place, index) => {
      if (!hasCoordinates(place)) return;
      let key = String(place.id);
      if (zoom < CLUSTER_BELOW_ZOOM && place.id !== selectedId) {
        const point = instance.project([place.latitude, place.longitude], zoom);
        key = `${Math.floor(point.x / 40)}:${Math.floor(point.y / 40)}`;
      }
      cells.set(key, [...(cells.get(key) ?? []), { place, index }]);
    });

    for (const members of cells.values()) {
      if (members.length > 1) {
        const bounds = L.latLngBounds(members.map(({ place }) => [place.latitude, place.longitude]));
        L.marker(bounds.getCenter(), {
          icon: pinIcon(`+${members.length}`, "1px solid", false),
          title: `${members.length} usaha berdekatan`,
        })
          .on("click", () => instance.setView(bounds.getCenter(), Math.min(instance.getZoom() + 3, 17)))
          .addTo(group);
        continue;
      }
      const { place, index } = members[0]!;
      const selected = place.id === selectedId;
      const marker = L.marker([place.latitude, place.longitude], {
        icon: pinIcon(String(index + 1), TIER_BORDER[place.digital_tier], selected),
        title: place.title,
        zIndexOffset: selected ? 1000 : 0,
      })
        .bindPopup(popupContent(place, index, () => handlers.current.onDetail(place.id)), { autoPan: false })
        .on("click", () => handlers.current.onSelect(place.id))
        .addTo(group);
      if (selected && showPopup) marker.openPopup();
    }
  }, [places, selectedId, zoom, showPopup]);

  useEffect(() => {
    const target = places.find((place) => place.id === selectedId);
    const instance = map.current;
    if (!instance || !target || !hasCoordinates(target)) return;
    const point = L.latLng(target.latitude, target.longitude);
    if (!instance.getBounds().contains(point)) instance.panTo(point);
  }, [selectedId]);

  return (
    <section className={`relative isolate bg-radar-soft ${className}`} aria-label="Peta usaha">
      <div ref={container} className="absolute inset-0 text-[#2f2324]" />
      <p className="absolute bottom-7 left-3 z-[500] sm:bottom-auto sm:top-3 border border-radar-border bg-radar-surface px-3 py-2 text-xs font-medium text-radar-ink">
        {located.length} usaha di peta
      </p>
      <div className="absolute right-3 top-3 z-[500] flex">
        <Button variant="outline" type="button" className="bg-card max-lg:min-h-11 ` min-w-11`" aria-label="Perbesar" onClick={() => map.current?.zoomIn()}>
          <TbPlus aria-hidden="true" className="mx-auto" />
        </Button>
        <Button variant="outline" type="button" className="bg-card max-lg:min-h-11 ` min-w-11`" aria-label="Perkecil" onClick={() => map.current?.zoomOut()}>
          <TbMinus aria-hidden="true" className="mx-auto" />
        </Button>
        <Button variant="outline" type="button" className="bg-card max-lg:min-h-11 ` inline-flex items-center gap-1`" onClick={fit}>
          <TbFocus2 aria-hidden="true" /> Pusatkan
        </Button>
      </div>
      <details className="absolute bottom-7 right-3 z-[500] max-w-64 border border-radar-border bg-radar-surface p-2 text-[11px] leading-4 text-radar-ink">
        <summary className="cursor-pointer font-medium">Arti pin</summary>
        <p className="mt-1">
          Angka = urutan daftar. Bingkai luar = terpilih. Tepi putus-putus = Belum terjamah, tipis = Dasar,
          tebal = Berkembang, ganda = Mapan.
        </p>
      </details>
    </section>
  );
}
