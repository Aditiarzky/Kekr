import { api } from "../../../lib/api";
import { RequestPayload } from "../types/requests";

export function createRequest(payload: RequestPayload) {
  return api.post("/api/requests", payload);
}

export function listRequestsUser(cursor?: string, limit?: number) {
  const params = new URLSearchParams();
  if (cursor) params.append("cursor", cursor);
  if (limit) params.append("limit", limit.toString());
  return api.get(`/api/requests?${params.toString()}`);
}
