import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import { Badge } from "../../../components/ui/badge.js";
import { Button } from "../../../components/ui/button.js";
import { TbFocus2, TbMinus, TbPlus, TbRefresh } from "react-icons/tb";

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
  /** Wilayah yang dipilih lewat pencarian atau daftar; peta diarahkan ke sana. */
  focus: { code: string; key: number } | null;
  header: ReactNode;
  action: ReactNode;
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
        return `${x.toFixed(1)},${y.toFixed(1)}`;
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
      {shapes.map((s) => {
        const isSelected = Boolean(s.code && s.code === selectedCode);
        return (
          <path
            key={s.key}
            d={s.path}
            data-key={s.key}
            style={{
              strokeWidth: isSelected
                ? "calc(2.5px / var(--map-k, 1))"
                : "calc(0.8px / var(--map-k, 1))",
            }}
            className={`stroke-radar-surface ${
              !s.code
                ? "fill-radar-border opacity-40"
                : isSelected
                  ? "cursor-pointer fill-radar-primary"
                  : monitored.has(s.code)
                    ? "cursor-pointer fill-radar-secondary hover:opacity-75"
                    : "cursor-pointer fill-radar-border hover:fill-radar-muted"
            }`}
          />
        );
      })}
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
  focus,
  header,
  action,
}: RegionMapProps) {
  const [features, setFeatures] = useState<GeoJsonFeature[]>([]);
  const [status, setStatus] = useState<"loading" | "error" | "ready">(
    "loading",
  );
  const [attempt, setAttempt] = useState(0);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const frame = useRef<HTMLDivElement>(null);
  const groupRef = useRef<SVGGElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);

  const viewRef = useRef<View>({ x: 0, y: 0, k: 1 });
  const sizeRef = useRef({ w: 0, h: 0 });
  const rafRef = useRef<number | null>(null);
  const strokeTimerRef = useRef<number | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const press = useRef({ x: 0, y: 0, key: "", moved: false });
  const hoveredKeyRef = useRef<string>("");

  const applyView = useCallback((animate: boolean) => {
    const g = groupRef.current;
    if (!g) return;

    const commit = () => {
      rafRef.current = null;
      const { x, y, k } = viewRef.current;
      g.style.transition = animate ? "transform 350ms ease" : "none";
      g.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${k})`;

      // Sinkronkan ketebalan stroke hanya setelah zoom berhenti agar GPU tetap mulus
      if (strokeTimerRef.current !== null) {
        window.clearTimeout(strokeTimerRef.current);
      }
      strokeTimerRef.current = window.setTimeout(
        () => {
          g.style.setProperty("--map-k", String(viewRef.current.k));
          strokeTimerRef.current = null;
        },
        animate ? 360 : 120,
      );
    };

    if (animate) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      commit();
    } else if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(commit);
    }
  }, []);

  const hideTooltip = useCallback(() => {
    hoveredKeyRef.current = "";
    const tip = tooltipRef.current;
    if (tip) tip.style.opacity = "0";
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (strokeTimerRef.current !== null) {
        window.clearTimeout(strokeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    fetch("/data/geoBoundaries-IDN-ADM2_map-simplified.geojson", {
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
  const shapeByKey = useMemo(
    () => new Map(shapes.map((shape) => [shape.key, shape])),
    [shapes],
  );
  const selected = catalogRegions.find((r) => r.code === selectedCode);

  const fit = useCallback(
    ([x0, y0, x1, y1]: Box) => {
      const { w, h } = sizeRef.current;
      if (!w) return;
      const k = Math.min(60, (w - 32) / (x1 - x0), (h - 32) / (y1 - y0));
      viewRef.current = {
        k,
        x: w / 2 - ((x0 + x1) / 2) * k,
        y: h / 2 - ((y0 + y1) / 2) * k,
      };
      applyView(true);
    },
    [applyView],
  );

  const fitCodes = useCallback(
    (codes: Set<string>) => {
      const boxes = shapes.filter((s) => codes.has(s.code)).map((s) => s.box);
      if (!boxes.length) return;
      fit([
        Math.min(...boxes.map((b) => b[0])) - 3,
        Math.min(...boxes.map((b) => b[1])) - 3,
        Math.max(...boxes.map((b) => b[2])) + 3,
        Math.max(...boxes.map((b) => b[3])) + 3,
      ]);
    },
    [shapes, fit],
  );

  const zoomAt = useCallback(
    (factor: number, px: number, py: number, animate = false) => {
      const v = viewRef.current;
      const k = Math.min(80, Math.max(0.25, v.k * factor));
      const ratio = k / v.k;
      viewRef.current = {
        k,
        x: px - (px - v.x) * ratio,
        y: py - (py - v.y) * ratio,
      };
      applyView(animate);
    },
    [applyView],
  );

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      const next = {
        w: entry.contentRect.width,
        h: entry.contentRect.height,
      };
      sizeRef.current = next;
      setSize(next);
    });
    observer.observe(node);

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = node.getBoundingClientRect();
      zoomAt(
        Math.exp(-e.deltaY * 0.0015),
        e.clientX - rect.left,
        e.clientY - rect.top,
        false,
      );
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      observer.disconnect();
      node.removeEventListener("wheel", onWheel);
    };
  }, [zoomAt]);

  useEffect(() => {
    if (size.w > 0) fit(INDONESIA);
  }, [size.w, size.h, fit]);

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
    hideTooltip();
  };

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const p = local(e);
    const last = pointers.current.get(e.pointerId);
    if (!last) {
      const key = (e.target as Element).getAttribute("data-key") ?? "";
      const tip = tooltipRef.current;
      if (!tip) return;
      const found = key ? shapeByKey.get(key) : undefined;
      if (!found) {
        if (hoveredKeyRef.current) hideTooltip();
        return;
      }
      if (hoveredKeyRef.current !== key) {
        hoveredKeyRef.current = key;
        tip.textContent = found.name;
      }
      const left = Math.max(8, Math.min(p.x + 12, sizeRef.current.w - 232));
      const top = Math.max(p.y - 36, 8);
      tip.style.transform = `translate3d(${left}px, ${top}px, 0)`;
      tip.style.opacity = "1";
      return;
    }

    const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
    pointers.current.set(e.pointerId, p);
    if (other) {
      const before = Math.hypot(last.x - other.x, last.y - other.y);
      const after = Math.hypot(p.x - other.x, p.y - other.y);
      if (before > 0) {
        zoomAt(after / before, (p.x + other.x) / 2, (p.y + other.y) / 2, false);
      }
      return;
    }
    if (Math.hypot(p.x - press.current.x, p.y - press.current.y) > 6) {
      press.current.moved = true;
    }
    if (press.current.moved) {
      viewRef.current = {
        ...viewRef.current,
        x: viewRef.current.x + p.x - last.x,
        y: viewRef.current.y + p.y - last.y,
      };
      applyView(false);
    }
  };

  const onPointerEnd = (e: PointerEvent<SVGSVGElement>) => {
    const wasDown = pointers.current.delete(e.pointerId);
    if (!wasDown || e.type === "pointercancel" || press.current.moved) return;
    const code = shapeByKey.get(press.current.key)?.code;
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
      viewRef.current = {
        ...viewRef.current,
        x: viewRef.current.x + pan[e.key][0],
        y: viewRef.current.y + pan[e.key][1],
      };
      applyView(false);
    } else if (e.key === "+" || e.key === "=") {
      zoomAt(1.4, sizeRef.current.w / 2, sizeRef.current.h / 2, true);
    } else if (e.key === "-") {
      zoomAt(1 / 1.4, sizeRef.current.w / 2, sizeRef.current.h / 2, true);
    } else {
      return;
    }
    e.preventDefault();
  };

  useEffect(() => {
    if (focus && status === "ready") fitCodes(new Set([focus.code]));
  }, [focus, status, fitCodes]);

  return (
    <section
      className="w-full min-w-0 max-w-full overflow-hidden border border-radar-border bg-radar-surface"
      aria-label="Peta wilayah pantauan"
    >
      <div className="space-y-2 border-b border-radar-border p-3">
        {header}
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {AREAS.map(([label, box]) => (
            <Button
              key={label}
              type="button"
              variant="outline"
              size="sm"
              className="shrink-0 bg-card max-lg:min-h-11"
              onClick={() => fit(box)}
            >
              {label}
            </Button>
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
          onPointerLeave={hideTooltip}
          onKeyDown={onMapKey}
        >
          <g
            ref={groupRef}
            className="motion-reduce:!transition-none"
            style={{
              transformOrigin: "0 0",
              willChange: "transform",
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
            onClick={() =>
              zoomAt(1.6, sizeRef.current.w / 2, sizeRef.current.h / 2, true)
            }
          >
            <TbPlus aria-hidden="true" />
          </button>
          <button
            type="button"
            className={buttonClass}
            aria-label="Perkecil"
            onClick={() =>
              zoomAt(
                1 / 1.6,
                sizeRef.current.w / 2,
                sizeRef.current.h / 2,
                true,
              )
            }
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

        <div
          ref={tooltipRef}
          className="pointer-events-none absolute left-0 top-0 z-20 max-w-56 border border-radar-border bg-radar-surface px-2.5 py-1.5 text-xs font-semibold text-radar-ink opacity-0 shadow-lg transition-opacity duration-75"
        />
      </div>

      <div
        className="flex min-w-0 flex-col gap-3 border-t border-radar-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        aria-live="polite"
      >
        {selected ? (
          <>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-radar-ink">
                {selected.name}
              </p>
              <Badge
                variant={monitored.has(selected.code) ? "success" : "outline"}
              >
                {monitored.has(selected.code) ? "Dipantau" : "Belum dipantau"}
              </Badge>
            </div>
            {action}
          </>
        ) : (
          <p className="text-sm text-radar-ink/70">
            Klik wilayah di peta atau cari namanya untuk memilih.
          </p>
        )}
      </div>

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
