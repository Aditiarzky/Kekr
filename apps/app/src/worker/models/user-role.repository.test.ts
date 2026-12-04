import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "../db/schema.js";
import {
  findAdminUserRoleRepo,
  updateAdminUserRoleRepo,
} from "./user.repository.js";
import { updateAdminUserRoleService } from "../services/admin.service.js";

describe("admin user role changes", () => {
  const client = createClient({ url: "file::memory:" });
  const db = drizzle(client, { schema });

  beforeEach(async () => {
    await client.execute("DROP TABLE IF EXISTS users");
    await client.execute(`
      CREATE TABLE users (
        id INTEGER PRIMARY KEY,
        role TEXT NOT NULL,
        status TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `);
  });

  afterEach(async () => {
    await client.execute("DELETE FROM users");
  });

  afterAll(() => client.close());

  it("only promotes approved accounts and prevents changing the actor role", async () => {
    await client.execute(
      "INSERT INTO users (id, role, status, updated_at) VALUES (1, 'user', 'pending', 1)",
    );
    await client.execute(
      "INSERT INTO users (id, role, status, updated_at) VALUES (2, 'user', 'approved', 1)",
    );

    await expect(
      updateAdminUserRoleService(db, 1, 2, "admin"),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      updateAdminUserRoleService(db, 2, 2, "admin"),
    ).rejects.toMatchObject({ status: 403 });

    const approvedUser = await updateAdminUserRoleService(db, 2, 1, "admin");
    expect(approvedUser).toMatchObject({ id: 2, role: "admin" });
  });

  it("does not demote the last approved administrator", async () => {
    await client.execute(
      "INSERT INTO users (id, role, status, updated_at) VALUES (1, 'admin', 'approved', 1)",
    );

    const updated = await updateAdminUserRoleRepo(db, 1, "user");
    const current = await findAdminUserRoleRepo(db, 1);

    expect(updated).toBeUndefined();
    expect(current).toMatchObject({ id: 1, role: "admin", status: "approved" });
  });

  it("allows demoting one administrator when another approved administrator remains", async () => {
    await client.execute(
      "INSERT INTO users (id, role, status, updated_at) VALUES (1, 'admin', 'approved', 1)",
    );
    await client.execute(
      "INSERT INTO users (id, role, status, updated_at) VALUES (2, 'admin', 'approved', 1)",
    );

    const updated = await updateAdminUserRoleRepo(db, 2, "user");

    expect(updated).toMatchObject({ id: 2, role: "user", status: "approved" });
  });
});
