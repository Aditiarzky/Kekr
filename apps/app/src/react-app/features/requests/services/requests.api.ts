import { api } from "../../../lib/api";
import {
  ListRequestsUserItem,
  ListRequestsUserResponse,
  RequestCategory,
  RequestListQuery,
  RequestPayload,
  RequestRegion,
} from "../types/requests";

type CatalogResponse<T> = { ok: boolean; data: T };

export function listRequestCategories(query = "") {
  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim());
  return api.get<CatalogResponse<RequestCategory[]>>(`/api/categories?${params.toString()}`)
    .then((response) => response.data);
}

export function createRequestCategory(name: string) {
  return api.post<CatalogResponse<RequestCategory>>("/api/categories", { name })
    .then((response) => response.data);
}

export function listRequestRegions(parent?: string) {
  return api.get<CatalogResponse<RequestRegion[]>>("/api/regions", {
    parent,
    level: parent ? undefined : "1",
  }).then((response) => response.data);
}

export function getRequestCoverage(categoryId: number, regionCode: string) {
  return api.get<CatalogResponse<{
    category_id: number;
    region_code: string;
    region_level: number;
    items: Array<{
      region_code: string;
      region_name: string;
      status: "none" | "fresh" | "stale" | "queued" | "running" | "failed";
      last_fetched_at: number | null;
      result_count: number | null;
    }>;
  }>>("/api/coverage", { category_id: categoryId, region_code: regionCode })
    .then((response) => response.data);
}

function mapListRequestsUserItem(item: ListRequestsUserItem) {
  return {
    id: item.id,
    status: item.status,
    type: item.type,
    result_count: item.result_count,
    error: item.error,
    created_at: item.created_at,
    started_at: item.started_at,
    finished_at: item.finished_at,
    coverage: {
      id: item.coverage.id,
      category_id: item.coverage.category_id,
      category_slug: item.coverage.category_slug,
      category_name: item.coverage.category_name,
      region_code: item.coverage.region_code,
      region_name: item.coverage.region_name,
      regency_code: item.coverage.regency_code,
    },
  };
}

export function createRequest(payload: RequestPayload) {
  return api.post("/api/requests", payload);
}

export function listRequestsUser(query: RequestListQuery = {}) {
  const params = new URLSearchParams();
  if (query.cursor) params.append("cursor", query.cursor);
  if (query.limit) params.append("limit", query.limit.toString());
  if (query.status) params.append("status", query.status);
  if (query.region_code) params.append("region_code", query.region_code);
  if (query.category_id) params.append("category_id", query.category_id.toString());
  return api
    .get<ListRequestsUserResponse>(`/api/requests?${params.toString()}`)
    .then((response) => {
      return {
        items: response.data.items.map(mapListRequestsUserItem),
        nextCursor: response.data.next_cursor,
        hasNextPage: response.data.has_next_page,
        summary: response.data.summary,
      };
    });
}
