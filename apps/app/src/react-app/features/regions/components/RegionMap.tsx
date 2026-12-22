import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { TbFocus2, TbMinus, TbPlus, TbRefresh, TbSearch } from "react-icons/tb";

type CatalogRegion = { code: string; name: string; kind: string | null };
type MonitoredRegion = { code: string; name: string };
type GeoJsonFeature = {
  properties?: Record<string, unknown>;
  geometry?: { type: "Polygon" | "MultiPolygon"; coordinates: unknown };
};
type RegionMapProps = {
  catalogRegions: CatalogRegion[];
  monitoredRegions: MonitoredRegion[];
  selectedCode: string;
  onSelectRegion: (region: CatalogRegion) => void;
};

type Box = [number, number, number, number]; // minX, minY, maxX, maxY
type Shape = {
  key: string;
  name: string;
  code: string;
  path: string;
  box: Box;
};
type View = { x: number; y: number; k: number };

const SCALE = 1000 / 48;
const project = (lon: number, lat: number) => [
  (lon - 94) * SCALE,
  (7 - lat) * SCALE,
];
const lonLatBox = (w: number, e: number, s: number, n: number): Box => [
  ...(project(w, n) as [number, number]),
  ...(project(e, s) as [number, number]),
];
const INDONESIA = lonLatBox(95, 141, -11, 6);
const AREAS: [string, Box][] = [
  ["Semua", INDONESIA],
  ["Sumatera", lonLatBox(95, 109, -6.2, 6)],
  ["Jawa", lonLatBox(105, 115, -8.9, -5.7)],
  ["Kalimantan", lonLatBox(108.5, 119.5, -4.3, 4.5)],
  ["Sulawesi", lonLatBox(118.5, 127, -6, 2)],
  ["Bali & Nusra", lonLatBox(114.4, 127.5, -11, -7.9)],
  ["Maluku", lonLatBox(124, 135, -8.5, 2.8)],
  ["Papua", lonLatBox(129, 141, -9.5, 0.5)],
];

// "Kota X" dan "Kabupaten X" harus tetap berbeda
const nameKey = (value: string, kind?: string | null) => {
  const clean = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[().,'-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const isKota = /^kota /.test(clean) || /kota/i.test(kind ?? "");
  const base = clean.replace(/^(kabupaten|kab|kota) /, "").replace(/ /g, "");
  return { base, key: isKota ? `kota:${base}` : base };
};

const toShape = (feature: GeoJsonFeature) => {
  const g = feature.geometry;
  if (!g) return null;
  const polygons = (
    g.type === "Polygon" ? [g.coordinates] : g.coordinates
  ) as number[][][][];
  const box: Box = [Infinity, Infinity, -Infinity, -Infinity];
  const path = polygons
    .flat()
    .map((ring) => {
      const points = ring.map(([lon, lat]) => {
        const [x, y] = project(lon, lat);
        box[0] = Math.min(box[0], x);
        box[1] = Math.min(box[1], y);
        box[2] = Math.max(box[2], x);
        box[3] = Math.max(box[3], y);
        return `${x.toFixed(2)},${y.toFixed(2)}`;
      });
      return `M${points.join("L")}Z`;
    })
    .join("");
  return { path, box };
};

const Shapes = memo(function Shapes({
  shapes,
  monitored,
  selectedCode,
}: {
  shapes: Shape[];
  monitored: Set<string>;
  selectedCode: string;
}) {
  return (
    <>
      {shapes.map((s) => (
        <path
          key={s.key}
          d={s.path}
          data-key={s.key}
          vectorEffect="non-scaling-stroke"
          strokeWidth={s.code && s.code === selectedCode ? 2.5 : 0.8}
          className={`stroke-radar-surface ${
            !s.code
              ? "fill-radar-border opacity-40"
              : s.code === selectedCode
                ? "cursor-pointer fill-radar-primary"
                : monitored.has(s.code)
                  ? "cursor-pointer fill-radar-secondary hover:opacity-75"
                  : "cursor-pointer fill-radar-border hover:fill-radar-muted"
          }`}
        />
      ))}
    </>
  );
});

const buttonClass =
  "flex size-11 items-center justify-center border border-radar-border bg-radar-surface text-radar-ink transition-colors hover:border-radar-primary hover:bg-radar-soft focus-visible:outline-2 focus-visible:outline-radar-primary";

export function RegionMap({
  catalogRegions,
  monitoredRegions,
  selectedCode,
  onSelectRegion,
}: RegionMapProps) {
  const [features, setFeatures] = useState<GeoJsonFeature[]>([]);
  const [status, setStatus] = useState<"loading" | "error" | "ready">(
    "loading",
  );
  const [attempt, setAttempt] = useState(0);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [animate, setAnimate] = useState(false);
  const [hover, setHover] = useState<{
    name: string;
    x: number;
    y: number;
  } | null>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const frame = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const press = useRef({ x: 0, y: 0, key: "", moved: false });

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    fetch("/data/geoBoundaries-IDN-ADM2_simplified.geojson", {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data: unknown) => {
        const collection = data as { features?: GeoJsonFeature[] };
        setFeatures(collection.features ?? []);
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });
    return () => controller.abort();
  }, [attempt]);

  const shapes = useMemo(() => {
    const exact = new Map<string, CatalogRegion>();
    const byBase = new Map<string, CatalogRegion | null>(); // null = ambigu
    for (const region of catalogRegions) {
      const { base, key } = nameKey(region.name, region.kind);
      exact.set(key, region);
      byBase.set(base, byBase.has(base) ? null : region);
    }
    return features.flatMap((feature, i): Shape[] => {
      const geo = toShape(feature);
      if (!geo) return [];
      const name = String(
        feature.properties?.shapeName ?? feature.properties?.name ?? "",
      );
      const { base, key } = nameKey(name);
      const region = exact.get(key) ?? byBase.get(base);
      return [
        {
          key: String(i),
          code: region?.code ?? "",
          name: region?.name ?? name,
          ...geo,
        },
      ];
    });
  }, [features, catalogRegions]);

  const monitored = useMemo(
    () => new Set(monitoredRegions.map((r) => r.code)),
    [monitoredRegions],
  );
  const selected = catalogRegions.find((r) => r.code === selectedCode);

  const fit = useCallback(
    ([x0, y0, x1, y1]: Box) => {
      if (!size.w) return;
      const k = Math.min(
        60,
        (size.w - 32) / (x1 - x0),
        (size.h - 32) / (y1 - y0),
      );
      setAnimate(true);
      setView({
        k,
        x: size.w / 2 - ((x0 + x1) / 2) * k,
        y: size.h / 2 - ((y0 + y1) / 2) * k,
      });
    },
    [size],
  );

  const fitCodes = (codes: Set<string>) => {
    const boxes = shapes.filter((s) => codes.has(s.code)).map((s) => s.box);
    if (!boxes.length) return;
    fit([
      Math.min(...boxes.map((b) => b[0])) - 3,
      Math.min(...boxes.map((b) => b[1])) - 3,
      Math.max(...boxes.map((b) => b[2])) + 3,
      Math.max(...boxes.map((b) => b[3])) + 3,
    ]);
  };

  const zoomAt = useCallback((factor: number, px: number, py: number) => {
    setView((v) => {
      const k = Math.min(80, Math.max(0.25, v.k * factor));
      const ratio = k / v.k;
      return { k, x: px - (px - v.x) * ratio, y: py - (py - v.y) * ratio };
    });
  }, []);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({ w: entry.contentRect.width, h: entry.contentRect.height }),
    );
    observer.observe(node);
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = node.getBoundingClientRect();
      setAnimate(false);
      zoomAt(
        Math.exp(-e.deltaY * 0.0015),
        e.clientX - rect.left,
        e.clientY - rect.top,
      );
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      observer.disconnect();
      node.removeEventListener("wheel", onWheel);
    };
  }, [zoomAt]);

  useEffect(() => fit(INDONESIA), [fit]);

  const local = (e: PointerEvent) => {
    const rect = frame.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    const key = (e.target as Element).getAttribute("data-key") ?? "";
    press.current = { ...p, key, moved: pointers.current.size > 1 };
    setAnimate(false);
    setHover(null);
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const p = local(e);
    const last = pointers.current.get(e.pointerId);
    if (!last) {
      const key = (e.target as Element).getAttribute("data-key");
      const found = key ? shapes.find((s) => s.key === key) : undefined;
      setHover(found ? { name: found.name, ...p } : null);
      return;
    }
    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, p);
    if (other) {
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(p.x - other.x, p.y - other.y);
      if (before > 0)
        zoomAt(after / before, (p.x + other.x) / 2, (p.y + other.y) / 2);
      return;
    }
    if (Math.hypot(p.x - press.current.x, p.y - press.current.y) > 6)
      press.current.moved = true;
    if (press.current.moved)
      setView((v) => ({ ...v, x: v.x + p.x - last.x, y: v.y + p.y - last.y }));
  };

  const onPointerEnd = (e: PointerEvent<SVGSVGElement>) => {
    const wasDown = pointers.current.delete(e.pointerId);
    if (!wasDown || e.type === "pointercancel" || press.current.moved) return;
    const code = shapes.find((s) => s.key === press.current.key)?.code;
    const region = catalogRegions.find((r) => r.code === code);
    if (region) onSelectRegion(region);
  };

  const onMapKey = (e: KeyboardEvent) => {
    const pan: Record<string, [number, number]> = {
      ArrowLeft: [60, 0],
      ArrowRight: [-60, 0],
      ArrowUp: [0, 60],
      ArrowDown: [0, -60],
    };
    if (pan[e.key]) {
      setView((v) => ({
        ...v,
        x: v.x + pan[e.key][0],
        y: v.y + pan[e.key][1],
      }));
    } else if (e.key === "+" || e.key === "=")
      zoomAt(1.4, size.w / 2, size.h / 2);
    else if (e.key === "-") zoomAt(1 / 1.4, size.w / 2, size.h / 2);
    else return;
    e.preventDefault();
  };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? catalogRegions
          .filter((r) => r.name.toLowerCase().includes(q))
          .slice(0, 8)
      : [];
  }, [query, catalogRegions]);

  const choose = (region: CatalogRegion) => {
    setQuery("");
    onSelectRegion(region);
    fitCodes(new Set([region.code]));
  };

  const onSearchKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown")
      setActive((i) => Math.min(i + 1, results.length - 1));
    else if (e.key === "ArrowUp") setActive((i) => Math.max(i - 1, 0));
    else if (e.key === "Enter" && results[active]) choose(results[active]);
    else if (e.key === "Escape") setQuery("");
    else return;
    e.preventDefault();
  };

  return (
    <section
      className="w-full min-w-0 max-w-full overflow-hidden border border-radar-border bg-radar-surface"
      aria-label="Peta wilayah pantauan"
    >
      <div className="space-y-3 border-b border-radar-border p-3 sm:p-4">
        <div className="relative">
          <TbSearch
            aria-hidden="true"
            className="absolute left-3 top-3.5 text-radar-muted"
          />
          <input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onSearchKey}
            placeholder="Cari kabupaten atau kota"
            aria-label="Cari kabupaten atau kota"
            className="h-11 w-full border border-radar-border bg-radar-canvas pl-9 pr-3 text-base text-radar-ink outline-none focus:border-radar-primary sm:text-sm"
          />
          {query.trim() && (
            <ul className="absolute inset-x-0 top-full z-30 max-h-72 max-w-full overflow-x-hidden overflow-y-auto border border-radar-border bg-radar-surface shadow-lg">
              {results.map((r, i) => (
                <li key={r.code}>
                  <button
                    type="button"
                    onClick={() => choose(r)}
                    className={`flex min-h-11 w-full items-center justify-between gap-3 px-3 text-left text-sm text-radar-ink hover:bg-radar-soft ${i === active ? "bg-radar-soft" : ""}`}
                  >
                    {r.name}
                    {monitored.has(r.code) && (
                      <span className="text-xs text-radar-muted">Dipantau</span>
                    )}
                  </button>
                </li>
              ))}
              {!results.length && (
                <li className="p-3 text-sm text-radar-muted">
                  Tidak ditemukan. Coba nama yang lebih pendek.
                </li>
              )}
            </ul>
          )}
        </div>
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {AREAS.map(([label, box]) => (
            <button
              key={label}
              type="button"
              onClick={() => fit(box)}
              className="h-11 shrink-0 border border-radar-border px-3 text-xs font-medium text-radar-ink hover:border-radar-primary hover:bg-radar-soft"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={frame}
        className="relative h-[360px] w-full max-w-full overflow-hidden bg-radar-canvas sm:h-[440px] lg:h-[520px]"
      >
        {status !== "ready" && (
          <div className="absolute inset-0 z-10 grid place-content-center justify-items-center gap-3 text-sm text-radar-muted">
            {status === "loading"
              ? "Memuat peta wilayah…"
              : "Peta gagal dimuat. Periksa koneksi."}
            {status === "error" && (
              <button
                type="button"
                className="border border-radar-border px-3 py-2"
                onClick={() => setAttempt((n) => n + 1)}
              >
                Coba lagi
              </button>
            )}
          </div>
        )}
        <svg
          width="100%"
          height="100%"
          tabIndex={0}
          role="application"
          aria-label="Peta Indonesia. Panah untuk menggeser, plus dan minus untuk zoom. Gunakan pencarian untuk memilih wilayah."
          className="block h-full w-full max-w-full touch-none select-none cursor-grab active:cursor-grabbing"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onPointerLeave={() => setHover(null)}
          onKeyDown={onMapKey}
        >
          <g
            className="motion-reduce:!transition-none"
            style={{
              transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`,
              transformOrigin: "0 0",
              transition: animate ? "transform 350ms ease" : "none",
            }}
          >
            <Shapes
              shapes={shapes}
              monitored={monitored}
              selectedCode={selectedCode}
            />
          </g>
        </svg>

        <div className="absolute right-3 top-3 flex flex-col gap-1">
          <button
            type="button"
            className={buttonClass}
            aria-label="Perbesar"
            onClick={() => {
              setAnimate(true);
              zoomAt(1.6, size.w / 2, size.h / 2);
            }}
          >
            <TbPlus aria-hidden="true" />
          </button>
          <button
            type="button"
            className={buttonClass}
            aria-label="Perkecil"
            onClick={() => {
              setAnimate(true);
              zoomAt(1 / 1.6, size.w / 2, size.h / 2);
            }}
          >
            <TbMinus aria-hidden="true" />
          </button>
          <button
            type="button"
            className={buttonClass}
            aria-label="Lihat seluruh Indonesia"
            title="Seluruh Indonesia"
            onClick={() => fit(INDONESIA)}
          >
            <TbRefresh aria-hidden="true" />
          </button>
          {monitored.size > 0 && (
            <button
              type="button"
              className={buttonClass}
              aria-label="Fokus ke wilayah dipantau"
              title="Wilayah dipantau"
              onClick={() => fitCodes(monitored)}
            >
              <TbFocus2 aria-hidden="true" />
            </button>
          )}
        </div>

        {hover && (
          <div
            className="pointer-events-none absolute z-20 max-w-56 border border-radar-border bg-radar-surface px-2.5 py-1.5 text-xs font-semibold text-radar-ink shadow-lg"
            style={{
              left: Math.max(8, Math.min(hover.x + 12, size.w - 232)),
              top: Math.max(hover.y - 36, 8),
            }}
          >
            {hover.name}
          </div>
        )}
      </div>

      {selected && (
        <div
          className="flex min-w-0 flex-col gap-3 border-t border-radar-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          aria-live="polite"
        >
          <div className="min-w-0">
            <p className="text-sm font-semibold text-radar-ink">
              {selected.name}
            </p>
            <p className="text-xs text-radar-muted">
              {monitored.has(selected.code)
                ? "Sudah dipantau"
                : "Belum dipantau"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => fitCodes(new Set([selected.code]))}
            className="min-h-11 w-full shrink-0 border border-radar-border px-3 text-xs text-radar-ink hover:border-radar-primary sm:w-auto"
          >
            Lihat di peta
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-4 border-t border-radar-border px-4 py-3 text-xs text-radar-muted">
        {[
          ["bg-radar-secondary", "Dipantau"],
          ["bg-radar-border", "Belum dipantau"],
          ["bg-radar-primary", "Dipilih"],
        ].map(([color, label]) => (
          <span key={label} className="inline-flex items-center gap-2">
            <span className={`size-2.5 ${color}`} aria-hidden="true" />
            {label}
          </span>
        ))}
      </div>
    </section>
  );
}
