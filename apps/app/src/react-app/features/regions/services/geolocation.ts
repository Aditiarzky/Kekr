type Polygon = number[][][];
type Feature = {
  properties?: Record<string, unknown>;
  geometry?: { type: string; coordinates: unknown };
};

type BoundaryCollection = { features: Feature[] };
type CatalogRegion = { code: string; name: string; kind: string | null };

export type RegionSuggestion = { code: string; name: string };

export async function suggestRegionFromGeolocation(): Promise<RegionSuggestion | null> {
  if (!navigator.geolocation)
    throw new Error("Geolokasi tidak tersedia di browser ini.");
  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, (error) => {
      const message = error.code === 1
        ? "Izin lokasi ditolak oleh browser."
        : error.code === 2
          ? "Lokasi tidak tersedia."
          : error.code === 3
            ? "Permintaan lokasi terlalu lama."
            : "Lokasi gagal diperoleh.";
      console.error("[regions] Geolocation API error", {
        code: error.code,
        browserMessage: error.message,
        message,
      });
      reject(new Error(message));
    }, {
      enableHighAccuracy: false,
      maximumAge: 300_000,
      timeout: 10_000,
    });
  });

  const datasetPath = "/data/geoBoundaries-IDN-ADM2_simplified.geojson";
  const response = await fetch(datasetPath, { cache: "force-cache" });
  if (!response.ok) {
    console.error("[regions] Gagal memuat dataset polygon", {
      path: datasetPath,
      status: response.status,
      statusText: response.statusText,
    });
    throw new Error("Dataset batas wilayah belum tersedia.");
  }
  const collection = (await response.json()) as BoundaryCollection;
  console.debug("[regions] Dataset polygon dimuat", {
    featureCount: collection.features?.length ?? 0,
  });
  const point: [number, number] = [
    position.coords.longitude,
    position.coords.latitude,
  ];
  const matches = collection.features.filter(
    (feature) => feature.geometry && geometryContains(feature.geometry, point),
  );
  console.info("[regions] Hasil point-in-polygon", { matchCount: matches.length });
  if (matches.length !== 1) {
    console.warn("[regions] Lokasi tidak memiliki tepat satu polygon", { matchCount: matches.length });
    return null;
  }

  const polygonName = String(matches[0]?.properties?.shapeName ?? matches[0]?.properties?.name ?? "");
  if (!polygonName) {
    console.error("[regions] Polygon tidak memiliki nama wilayah", {
      properties: matches[0]?.properties,
    });
    return null;
  }

  const regionsResponse = await fetch("/api/regions?level=2", {
    credentials: "same-origin",
    headers: { Accept: "application/json" },
  });
  if (!regionsResponse.ok) {
    console.error("[regions] Gagal memuat daftar kabupaten/kota", {
      status: regionsResponse.status,
      statusText: regionsResponse.statusText,
    });
    throw new Error("Daftar kabupaten/kota tidak dapat dimuat.");
  }
  const regionsBody = await regionsResponse.json() as { ok: boolean; data: CatalogRegion[] };
  const catalogRegions = regionsBody.data ?? [];
  console.info("[regions] Daftar kabupaten/kota diterima", {
    ok: regionsBody.ok,
    count: catalogRegions.length,
    sample: catalogRegions.slice(0, 10).map((region) => ({ code: region.code, name: region.name })),
    polygonName,
    normalizedPolygonName: normalizeRegionName(polygonName),
  });
  const candidates = catalogRegions.filter((region) => sameRegionName(region.name, polygonName));
  console.info("[regions] Hasil name mapping", {
    polygonName,
    candidateCount: candidates.length,
    candidateCodes: candidates.map((candidate) => candidate.code),
  });
  if (candidates.length !== 1) {
    console.warn("[regions] Nama polygon tidak dapat dipetakan secara unik", {
      polygonName,
      candidateCount: candidates.length,
    });
    return null;
  }
  return { code: candidates[0]!.code, name: candidates[0]!.name };
}

function sameRegionName(catalogName: string, polygonName: string) {
  const catalog = normalizeRegionName(catalogName);
  const polygon = normalizeRegionName(polygonName);
  return catalog === polygon || stripAdministrativePrefix(catalog) === stripAdministrativePrefix(polygon);
}

function normalizeRegionName(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[().,'’`-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripAdministrativePrefix(value: string) {
  return value
    .replace(/^(kabupaten|kab\.?|kota|city)\s+/i, "")
    .trim();
}

function geometryContains(
  geometry: { type: string; coordinates: unknown },
  point: [number, number],
) {
  if (geometry.type === "Polygon")
    return polygonContains(geometry.coordinates as Polygon, point);
  if (geometry.type === "MultiPolygon") {
    return (geometry.coordinates as Polygon[][]).some((polygon) => polygonContains(polygon, point));
  }
  return false;
}

function polygonContains(polygon: Polygon, point: [number, number]) {
  return (
    pointInRing(polygon[0] ?? [], point) &&
    !polygon.slice(1).some((ring) => pointInRing(ring, point))
  );
}

function pointInRing(ring: number[][], [x, y]: [number, number]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i]?.[0] ?? 0;
    const yi = ring[i]?.[1] ?? 0;
    const xj = ring[j]?.[0] ?? 0;
    const yj = ring[j]?.[1] ?? 0;
    const intersects =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / (yj - yi || Number.EPSILON) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}
