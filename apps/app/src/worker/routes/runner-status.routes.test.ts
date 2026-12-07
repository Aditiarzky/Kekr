import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findActiveSession: vi.fn(),
  getRunnerStatus: vi.fn(),
}));

vi.mock("../services/session.service.js", () => ({
  SESSION_COOKIE_NAME: "__Host-umkm_session",
  findActiveSession: mocks.findActiveSession,
}));

vi.mock("../services/runner-status.service.js", () => ({
  getRunnerStatus: mocks.getRunnerStatus,
}));

import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import type { AppEnv } from "../types.js";
import { runnerStatusRoutes } from "./runner-status.routes.js";

function createTestApp() {
  const app = new Hono<AppEnv>();
  app.route("/api/runner-status", runnerStatusRoutes);
  app.onError((error, c) => {
    if (error instanceof HTTPException) {
      return c.json({ error: error.message }, error.status);
    }
    return c.json({ error: "Terjadi kesalahan internal." }, 500);
  });
  return app;
}

function testEnvironment() {
  return {
    TURSO_DATABASE_URL: "libsql://test-db.turso.io",
    TURSO_AUTH_TOKEN: "test-database-token",
  };
}

function sessionCookie() {
  return { Cookie: "__Host-umkm_session=test-session" };
}

describe("runner status routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("requires a signed-in session", async () => {
    const response = await createTestApp().request(
      "/api/runner-status",
      {},
      testEnvironment(),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      ok: false,
      error: "Sesi diperlukan.",
    });
    expect(mocks.getRunnerStatus).not.toHaveBeenCalled();
  });

  it("requires an approved account", async () => {
    mocks.findActiveSession.mockResolvedValue({
      userId: 7,
      email: "pending@example.test",
      name: "Pending User",
      role: "user",
      status: "pending",
      purpose: "testing",
    });

    const response = await createTestApp().request(
      "/api/runner-status",
      { headers: sessionCookie() },
      testEnvironment(),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      ok: false,
      error: "Akun belum disetujui untuk mengakses fitur ini.",
    });
    expect(mocks.getRunnerStatus).not.toHaveBeenCalled();
  });

  it("returns runner status for an approved account", async () => {
    mocks.findActiveSession.mockResolvedValue({
      userId: 8,
      email: "approved@example.test",
      name: "Approved User",
      role: "user",
      status: "approved",
      purpose: "testing",
    });
    mocks.getRunnerStatus.mockResolvedValue({
      server_time: 1_800_000_000,
      offline_after_seconds: 90,
      runners: [],
    });

    const response = await createTestApp().request(
      "/api/runner-status",
      { headers: sessionCookie() },
      testEnvironment(),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      server_time: 1_800_000_000,
      offline_after_seconds: 90,
      runners: [],
    });
  });
});
