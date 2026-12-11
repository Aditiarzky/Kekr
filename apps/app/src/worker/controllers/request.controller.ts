import type { Context } from "hono";
import type { AppEnv } from "../types.js";
import { listUserRequests } from "../services/request-list.service.js";
import { createDataRequest } from "../services/request.service.js";

export async function getRequestsController(
  c: Context<AppEnv>,
  query: {
    cursor?: string;
    limit?: number;
    status?: "queued" | "running" | "done" | "failed";
    region_code?: string;
    category_id?: number;
  },
) {
  const authUser = c.get("authUser");
  return c.json({
    ok: true,
    data: await listUserRequests(
      c.get("db"),
      authUser.id,
      authUser.role === "admin" ? "admin" : "user",
      query,
    ),
  });
}

type RequestBody = {
  region_code?: string;
  regency_code?: string;
  category_id: number;
};

export async function postRequestController(
  c: Context<AppEnv>,
  params: RequestBody,
) {
  const result = await createDataRequest(
    c.get("db"),
    c.get("authUser").id,
    c.get("authUser").role === "admin" ? "admin" : "user",
    params,
  );

  if (!result.ok) {
    return c.json(
      { ok: false, code: result.code, error: result.error },
      result.status,
    );
  }

  const firstItem = result.items[0];
  return c.json({
    ok: true,
    data: {
      status: result.items.every((item) => item.status === "fresh")
        ? "fresh"
        : result.items.some((item) => item.status === "running")
          ? "running"
          : "queued",
      coverage: {
        category_id: result.category_id,
        region_level: result.level,
      },
      requests: result.items,
      ...(result.items.length === 1 && firstItem
        ? {
            job: firstItem.job,
            usage_log: firstItem.usage_log,
            coverage: {
              category_id: result.category_id,
              region_code: firstItem.region_code,
              region_level: result.level,
            },
            watchers: firstItem.job ? [{ user_id: c.get("authUser").id }] : [],
          }
        : {}),
    },
  });
}
