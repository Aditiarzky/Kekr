import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findRunnerStatusRows: vi.fn(),
  findSettingValue: vi.fn(),
}));

vi.mock("../models/runner.repository.js", () => ({
  findRunnerStatusRows: mocks.findRunnerStatusRows,
}));

vi.mock("../models/setting.repository.js", () => ({
  findSettingValue: mocks.findSettingValue,
}));

import type { Database } from "../db/index.js";
import { getRunnerStatus } from "./runner-status.service.js";

const database = {} as Database;

describe("getRunnerStatus", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findSettingValue.mockResolvedValue(undefined);
  });

  it("uses the configured timeout and treats its exact boundary as online", async () => {
    mocks.findSettingValue.mockResolvedValue({ value: "120" });
    mocks.findRunnerStatusRows.mockResolvedValue([
      { id: "before", version: "1.0", lastSeenAt: 881 },
      { id: "boundary", version: "1.0", lastSeenAt: 880 },
      { id: "after", version: "1.0", lastSeenAt: 879 },
      { id: "never-seen", version: null, lastSeenAt: null },
    ]);

    const result = await getRunnerStatus(database, 1_000);

    expect(result.offline_after_seconds).toBe(120);
    expect(result.runners.map(({ id, status }) => [id, status])).toEqual([
      ["before", "online"],
      ["boundary", "online"],
      ["after", "offline"],
      ["never-seen", "offline"],
    ]);
  });

  it("uses the documented default when the setting has not been saved", async () => {
    mocks.findRunnerStatusRows.mockResolvedValue([]);

    const result = await getRunnerStatus(database, 1_000);

    expect(result.offline_after_seconds).toBe(90);
    expect(result.runners).toEqual([]);
  });

  it("rejects an invalid timeout setting instead of silently using a fallback", async () => {
    mocks.findSettingValue.mockResolvedValue({ value: "not-a-number" });

    await expect(getRunnerStatus(database, 1_000)).rejects.toThrow(
      "Setting runner.offline_after_seconds harus berupa bilangan bulat",
    );
  });

  it("returns only runner status fields and never exposes the token hash", async () => {
    mocks.findRunnerStatusRows.mockResolvedValue([
      {
        id: "runner-a",
        version: "1.0",
        lastSeenAt: 999,
        tokenHash: "must-not-be-returned",
      },
    ]);

    const result = await getRunnerStatus(database, 1_000);

    expect(result.runners[0]).toEqual({
      id: "runner-a",
      version: "1.0",
      status: "online",
      last_seen_at: 999,
    });
    expect(JSON.stringify(result)).not.toContain("must-not-be-returned");
  });
});
