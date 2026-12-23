import { HTTPException } from "hono/http-exception";
import type { Database } from "../db/index.js";
import {
  findPlaceCoverageDetails,
  findPlaceCoverageIds,
  findPlaceById,
  findPlacesByCoverage,
  isRegionMonitored,
  isPlaceWatched,
  insertPlaceWatch,
  deletePlaceWatch,
  getUserMonthlyExportQuota,
} from "../models/places.repository.js";
import { countUsageInPeriod, createUsageLog, getSetting } from "../models/request.repository.js";
import { scorePlace, type DigitalTier } from "../util/digital-score.js";
import { findActiveCategoryById, findRegionByCode } from "../models/catalog.repository.js";
import { decodeCursor, encodeCursor } from "../util/cursor.js";

export type PlaceListFilters = {
  region_code: string;
  category_id?: number;
  website_type?: string;
  region_match?: string;
  watched?: "true" | "false";
  q?: string;
  has_phone?: "true";
  min_rating?: number;
  incomplete?: "true";
  location_uncertain?: "true";
  tier?: DigitalTier;
  sort?: "score_asc" | "score_desc" | "rating_desc" | "reviews_desc" | "name_asc";
};

type Access = { userId: number; isAdmin: boolean };

export async function listPlaces(
  db: Database,
  query: PlaceListFilters & { cursor?: string; limit?: number },
  access: Access,
) {
  const limit = Math.min(query.limit ?? 20, 50);
  const signature = filterSignature(query);
  const afterId = query.cursor ? decodePlaceCursor(query.cursor, signature) : null;
  const { rows, summary } = await searchPlaces(db, query, access);

  let start = 0;
  if (afterId !== null) {
    const index = rows.findIndex((row) => row.id === afterId);
    if (index < 0) throw new HTTPException(400, { message: "Cursor tidak valid." });
    start = index + 1;
  }
  const items = rows.slice(start, start + limit);
  const hasMore = start + limit < rows.length;

  return {
    items,
    next_cursor: hasMore
      ? encodeCursor({ id: items[items.length - 1]!.id, signature })
      : null,
    has_next_page: hasMore,
    region_code: query.region_code,
    category_id: query.category_id,
    total: rows.length,
    summary,
  };
}

// Semua hasil filter dinilai di sini, sehingga urutan dan ringkasan tidak
// bergantung pada halaman yang sudah dimuat.
async function searchPlaces(db: Database, query: PlaceListFilters, access: Access) {
  const region = await findRegionByCode(db, query.region_code);
  if (!region) throw new HTTPException(404, { message: "Wilayah tidak ditemukan." });
  if (region.level !== 2 && region.level !== 3) {
    throw new HTTPException(400, {
      message: "region_code harus berupa kabupaten/kota atau kecamatan.",
    });
  }

  const regencyCode = region.level === 2 ? region.code : region.parentCode;
  if (!access.isAdmin && (!regencyCode || !(await isRegionMonitored(db, access.userId, regencyCode)))) {
    throw new HTTPException(403, {
      message: "Wilayah usaha belum termasuk wilayah pantauan Anda.",
    });
  }

  if (query.category_id === undefined) {
    throw new HTTPException(400, {
      message: "category_id wajib diberikan untuk daftar usaha.",
    });
  }

  const category = await findActiveCategoryById(db, query.category_id);
  if (!category) throw new HTTPException(404, { message: "Kategori aktif tidak ditemukan." });

  const coverages = await findPlaceCoverageIds(db, query.category_id, query.region_code);
  const found = coverages.length === 0
    ? []
    : await findPlacesByCoverage(db, {
        coverageIds: coverages.map(({ id }) => id),
        websiteType: query.website_type,
        regionMatch: query.region_match,
        watched: query.watched,
        q: query.q,
        userId: access.userId,
      });

  // Satu usaha bisa masuk lebih dari satu coverage.
  const unique = [...new Map(found.map((row) => [row.id, row])).values()];
  const now = Math.floor(Date.now() / 1000);
  const scored = unique
    .filter((row) =>
      (query.has_phone !== "true" || Boolean(row.phone?.trim())) &&
      (query.min_rating === undefined || (row.reviewRating ?? 0) >= query.min_rating) &&
      (query.incomplete !== "true" || !(row.hasThumbnail && row.hasHours && row.hasAbout)) &&
      (query.location_uncertain !== "true" || row.regionMatch !== "matched"))
    .map((row) => ({
      ...toPlaceResponse(row),
      ...scorePlace(row, now),
      is_watched: row.watchedBy !== null,
    }));

  const tiers: Record<DigitalTier, number> = { untouched: 0, basic: 0, growing: 0, mature: 0 };
  let totalScore = 0;
  for (const row of scored) {
    tiers[row.digital_tier] += 1;
    totalScore += row.digital_score;
  }
  const summary = {
    total: scored.length,
    average_score: scored.length ? Math.round(totalScore / scored.length) : 0,
    tiers,
  };

  const rows = query.tier ? scored.filter((row) => row.digital_tier === query.tier) : scored;
  const compare = {
    score_asc: (x: Row, y: Row) => x.digital_score - y.digital_score,
    score_desc: (x: Row, y: Row) => y.digital_score - x.digital_score,
    rating_desc: (x: Row, y: Row) => (y.review_rating ?? 0) - (x.review_rating ?? 0),
    reviews_desc: (x: Row, y: Row) => y.review_count - x.review_count,
    name_asc: (x: Row, y: Row) => x.title.localeCompare(y.title, "id"),
  };
  type Row = (typeof scored)[number];
  if (query.sort) {
    const order = compare[query.sort];
    rows.sort((x, y) => order(x, y) || x.id - y.id);
  }

  return { rows, summary };
}

export async function exportPlaces(db: Database, query: PlaceListFilters, access: Access) {
  const { rows } = await searchPlaces(db, query, access);

  if (!access.isAdmin && rows.length > 0) {
    const now = new Date();
    const period = now.toISOString().slice(0, 7);
    const setting = await getSetting(db, "quota.export.monthly_rows");
    const override = await getUserMonthlyExportQuota(db, access.userId);
    const limit = override ?? (setting === null ? 500 : Number(setting));
    await db.transaction(async (tx) => {
      const used = await countUsageInPeriod(tx, access.userId, "export_rows", period);
      if (used + rows.length > limit) {
        throw new HTTPException(429, {
          message: `Kuota ekspor tidak cukup: ${used}/${limit} baris terpakai, ${rows.length} dibutuhkan. Persempit filter.`,
        });
      }
      await createUsageLog(tx, {
        userId: access.userId,
        kind: "export_rows",
        amount: rows.length,
        period,
        refJobId: null,
      });
    });
  }

  const header = [
    "nama", "kategori", "alamat", "telepon", "website", "jenis_website",
    "rating", "jumlah_ulasan", "skor_digital", "tingkat", "latitude", "longitude",
  ];
  const lines = rows.map((row) => [
    row.title, row.category_raw, row.address, row.phone, row.website_raw,
    row.website_type, row.review_rating, row.review_count, row.digital_score,
    TIER_LABELS[row.digital_tier], row.latitude, row.longitude,
  ].map(csvCell).join(","));
  return "\uFEFF" + [header.join(","), ...lines].join("\r\n");
}

const TIER_LABELS: Record<DigitalTier, string> = {
  untouched: "Belum terjamah",
  basic: "Dasar",
  growing: "Berkembang",
  mature: "Mapan",
};

// Data hasil scraping tidak boleh dijalankan sebagai rumus oleh spreadsheet.
function csvCell(value: string | number | null) {
  let text = value === null ? "" : String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

export async function getPlaceDetail(
  db: Database,
  id: number,
  access: { userId: number; isAdmin: boolean },
) {
  const place = await findPlaceById(db, id);
  if (!place) throw new HTTPException(404, { message: "Usaha tidak ditemukan." });

  if (!access.isAdmin) {
    let regencyCode = place.regencyCode;
    if (!regencyCode && place.regionCode) {
      const placeRegion = await findRegionByCode(db, place.regionCode);
      regencyCode = placeRegion?.level === 2
        ? placeRegion.code
        : placeRegion?.parentCode ?? null;
    }
    if (!regencyCode || !(await isRegionMonitored(db, access.userId, regencyCode))) {
      throw new HTTPException(404, { message: "Usaha tidak ditemukan." });
    }
  }

  return {
    ...toPlaceResponse(place),
    ...scorePlace(place),
    is_watched: await isPlaceWatched(db, access.userId, id),
    coverages: await findPlaceCoverageDetails(db, id),
  };
}

export async function setPlaceWatch(
  db: Database,
  placeId: number,
  access: { userId: number; isAdmin: boolean },
) {
  await assertPlaceAccess(db, placeId, access);
  await insertPlaceWatch(db, access.userId, placeId);
  return { place_id: placeId, is_watched: true };
}

export async function unsetPlaceWatch(
  db: Database,
  placeId: number,
  access: { userId: number; isAdmin: boolean },
) {
  await assertPlaceAccess(db, placeId, access);
  await deletePlaceWatch(db, access.userId, placeId);
  return { place_id: placeId, is_watched: false };
}

async function assertPlaceAccess(
  db: Database,
  placeId: number,
  access: { userId: number; isAdmin: boolean },
) {
  const place = await findPlaceById(db, placeId);
  if (!place) throw new HTTPException(404, { message: "Usaha tidak ditemukan." });
  if (access.isAdmin) return;

  let regencyCode = place.regencyCode;
  if (!regencyCode && place.regionCode) {
    const placeRegion = await findRegionByCode(db, place.regionCode);
    regencyCode = placeRegion?.level === 2
      ? placeRegion.code
      : placeRegion?.parentCode ?? null;
  }
  if (!regencyCode || !(await isRegionMonitored(db, access.userId, regencyCode))) {
    throw new HTTPException(404, { message: "Usaha tidak ditemukan." });
  }
}

function filterSignature(query: PlaceListFilters) {
  return JSON.stringify([
    query.region_code, query.category_id, query.website_type, query.region_match,
    query.watched, query.q, query.has_phone, query.min_rating, query.incomplete,
    query.location_uncertain, query.tier, query.sort,
  ]);
}

function decodePlaceCursor(value: string, signature: string) {
  let cursor: { id?: unknown; signature?: unknown };
  try {
    cursor = decodeCursor<typeof cursor>(value);
  } catch {
    throw new HTTPException(400, { message: "Cursor tidak valid." });
  }
  if (typeof cursor.id !== "number" || cursor.signature !== signature) {
    throw new HTTPException(400, { message: "Cursor tidak valid." });
  }
  return cursor.id;
}

function toPlaceResponse(place: {
  id: number;
  placeId: string;
  cid: string | null;
  title: string;
  categoryRaw: string | null;
  address: string | null;
  boroughRaw: string | null;
  regionCode: string | null;
  regencyCode: string | null;
  regionMatch: string;
  latitude: number | null;
  longitude: number | null;
  phone: string | null;
  websiteRaw: string | null;
  websiteType: string;
  thumbnailUrl: string | null;
  reviewCount: number;
  reviewRating: number | null;
  lastReviewAt: number | null;
  hasThumbnail: number;
  hasHours: number;
  hasAbout: number;
  firstSeenAt: number;
  lastFetchedAt: number;
}) {
  return {
    id: place.id,
    place_id: place.placeId,
    cid: place.cid,
    title: place.title,
    category_raw: place.categoryRaw,
    address: place.address,
    borough_raw: place.boroughRaw,
    region_code: place.regionCode,
    regency_code: place.regencyCode,
    region_match: place.regionMatch,
    latitude: place.latitude,
    longitude: place.longitude,
    phone: place.phone,
    website_raw: place.websiteRaw,
    website_type: place.websiteType,
    thumbnail_url: place.thumbnailUrl,
    review_count: place.reviewCount,
    review_rating: place.reviewRating,
    last_review_at: place.lastReviewAt,
    has_thumbnail: place.hasThumbnail === 1,
    has_hours: place.hasHours === 1,
    has_about: place.hasAbout === 1,
    first_seen_at: place.firstSeenAt,
    last_fetched_at: place.lastFetchedAt,
  };
}
