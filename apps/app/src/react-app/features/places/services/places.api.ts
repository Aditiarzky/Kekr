import { api } from "../../../lib/api.js";
import type {
  PlaceDetail,
  PlaceItem,
  PlacesListQuery,
  PlacesListResponse,
} from "../types/places.js";

export function listPlaces(query: PlacesListQuery) {
  return api.get<PlacesListResponse>("/api/places", {
    region_code: query.region_code,
    category_id: query.category_id,
    website_type: query.website_type,
    region_match: query.region_match,
    watched: query.watched ? "true" : undefined,
    q: query.q,
    limit: query.limit,
    cursor: query.cursor,
  });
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
