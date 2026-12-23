import { api } from "../../../lib/api.js";
import type {
  PlaceDetail,
  PlaceItem,
  PlacesListQuery,
  PlacesListResponse,
} from "../types/places.js";

function toParams(query: PlacesListQuery) {
  return {
    region_code: query.region_code,
    category_id: query.category_id,
    website_type: query.website_type,
    region_match: query.region_match,
    watched: query.watched ? "true" : undefined,
    q: query.q,
    has_phone: query.has_phone ? "true" : undefined,
    min_rating: query.min_rating,
    incomplete: query.incomplete ? "true" : undefined,
    location_uncertain: query.location_uncertain ? "true" : undefined,
    tier: query.tier,
    sort: query.sort,
  };
}

export function listPlaces(query: PlacesListQuery) {
  return api.get<PlacesListResponse>("/api/places", {
    ...toParams(query),
    limit: query.limit,
    cursor: query.cursor,
  });
}

export async function exportPlacesCsv(query: PlacesListQuery) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(toParams(query))) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const response = await fetch(`/api/places/export?${params}`, { credentials: "same-origin" });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? "Ekspor CSV gagal.");
  }
  return response.blob();
}

export function getPlaceDetail(id: number) {
  return api
    .get<{ ok: boolean; data: PlaceDetail }>(`/api/places/${id}`)
    .then((response) => response.data);
}

export function watchPlace(id: number) {
  return api
    .post<{ ok: boolean; data: { place_id: number; is_watched: boolean } }>(
      `/api/places/${id}/watch`,
    )
    .then((response) => response.data);
}

export function unwatchPlace(id: number) {
  return api
    .delete<{ ok: boolean; data: { place_id: number; is_watched: boolean } }>(
      `/api/places/${id}/watch`,
    )
    .then((response) => response.data);
}
