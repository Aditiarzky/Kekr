import { api } from "../../../lib/api";
import { RequestPayload } from "../types/requests";

export function createRequest(payload: RequestPayload) {
  return api.post("/api/requests", payload);
}
