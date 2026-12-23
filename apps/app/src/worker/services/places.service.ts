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
} from "../models/places.repository.js";
import { findActiveCategoryById, findRegionByCode } from "../models/catalog.repository.js";
import { decodeCursor, encodeCursor } from "../util/cursor.js";

export async function listPlaces(
  db: Database,
  query: {
    region_code: string;
    category_id?: number;
    website_type?: string;
    region_match?: string;
    watched?: "true" | "false";
    q?: string;
    cursor?: string;
    limit?: number;
  },
  access: { userId: number; isAdmin: boolean },
) {
  const limit = Math.min(query.limit ?? 20, 50);
  const cursor = query.cursor
    ? decodePlaceCursor(query.cursor, query)
    : null;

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
  if (coverages.length === 0) {
    return {
      items: [],
      next_cursor: null,
      has_next_page: false,
      region_code: query.region_code,
      category_id: query.category_id,
    };
  }

  const rows = await findPlacesByCoverage(db, {
    coverageIds: coverages.map(({ id }) => id),
    cursorId: cursor?.id ?? null,
    limit,
    websiteType: query.website_type,
    regionMatch: query.region_match,
    watched: query.watched,
    q: query.q,
    userId: access.userId,
  });

  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore && items.length > 0
    ? encodeCursor({
        id: items[items.length - 1]!.id,
        region_code: query.region_code,
        category_id: query.category_id,
        website_type: query.website_type ?? null,
        region_match: query.region_match ?? null,
        watched: query.watched ?? null,
        q: query.q ?? null,
      })
    : null;

  return {
    items: await Promise.all(items.map(async (place) => ({
      ...toPlaceResponse(place),
      is_watched: await isPlaceWatched(db, access.userId, place.id),
    }))),
    next_cursor: nextCursor,
    has_next_page: hasMore,
    region_code: query.region_code,
    category_id: query.category_id,
  };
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

function decodePlaceCursor(
  value: string,
  query: {
    region_code: string;
    category_id?: number;
    website_type?: string;
    region_match?: string;
    watched?: "true" | "false";
    q?: string;
  },
) {
  let cursor: {
    id?: unknown;
    region_code?: unknown;
    category_id?: unknown;
    website_type?: unknown;
    region_match?: unknown;
    watched?: unknown;
    q?: unknown;
  };
  try {
    cursor = decodeCursor<typeof cursor>(value);
  } catch {
    throw new HTTPException(400, { message: "Cursor tidak valid." });
  }

  if (
    typeof cursor.id !== "number" ||
    !Number.isSafeInteger(cursor.id) ||
    cursor.id < 1 ||
    cursor.region_code !== query.region_code ||
    cursor.category_id !== query.category_id ||
    cursor.website_type !== (query.website_type ?? null) ||
    cursor.region_match !== (query.region_match ?? null) ||
    cursor.watched !== (query.watched ?? null) ||
    cursor.q !== (query.q ?? null)
  ) {
    throw new HTTPException(400, { message: "Cursor tidak valid." });
  }

  return { id: cursor.id as number };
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
