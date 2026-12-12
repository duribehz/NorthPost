import { describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import { errorHandler } from "@/infrastructure/http/error-handler.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import type { NewUser, UserChanges, UserProfile } from "../entities/user.js";
import type { DeleteUserOutcome, UserRepo } from "../interfaces/user-repo.js";

const createdAt = new Date("2026-12-12T12:00:00.000Z");

const user: UserProfile = {
  id: "10000000-0000-4000-8000-000000000001",
  firstName: "Ana",
  lastName: "López",
  userName: "ana",
  role: "seller",
  createdAt,
};

/** Who makes the requests: an admin, signed in from `actorSessionId`. */
const actor: UserProfile = {
  id: "10000000-0000-4000-8000-000000000002",
  firstName: "Luis",
  lastName: "Pérez",
  userName: "luis",
  role: "admin",
  createdAt,
};
const actorSessionId = "20000000-0000-4000-8000-000000000001";

const superAdmin: UserProfile = {
  id: "10000000-0000-4000-8000-000000000003",
  firstName: "Marta",
  lastName: "Soto",
  userName: "marta",
  role: "super_admin",
  createdAt,
};
const people = [user, actor, superAdmin];

const userJson = { ...user, createdAt: createdAt.toISOString() };

// Only the Drizzle repo is replaced: the routes run the real use cases and password hashing.
const userRepo = {
  findAll: mock(async () => [user]),
  findById: mock(async (id: string): Promise<UserProfile | undefined> =>
    people.find((person) => person.id === id),
  ),
  insert: mock(async ({ passwordHash: _, ...data }: NewUser): Promise<UserProfile | undefined> => ({
    ...user,
    ...data,
  })),
  userNameTaken: mock(async (_userName: string, _exceptId: string) => false),
  update: mock(
    async (
      id: string,
      { passwordHash: _, ...changes }: UserChanges,
    ): Promise<UserProfile | undefined> => ({
      ...user,
      id,
      ...changes,
    }),
  ),
  delete: mock(async (_id: string): Promise<DeleteUserOutcome> => ({ status: "deleted", user })),
  revokeSessions: mock(async (_userId: string, _exceptSessionId?: string) => {}),
} satisfies UserRepo;

mock.module("../repositories/user-repo.js", () => ({
  DrizzleUserRepo: function () {
    return userRepo;
  },
}));

const { usersRouter } = await import("../routers/users.js");

function createTestApp() {
  const app = new OpenAPIHono<State>();

  app.onError(errorHandler);
  app.use("*", async (ctx, next) => {
    ctx.set("userId", actor.id);
    ctx.set("sessionId", actorSessionId);
    await next();
  });
  app.route("/v1/users", usersRouter);
  configureOpenApi(app);

  return app;
}

function send(path: string, method: string, body: unknown) {
  return createTestApp().request(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const newUser = {
  firstName: " Ana ",
  lastName: " López ",
  userName: " ANA ",
  password: "una-contraseña-larga",
  role: "seller",
};

describe("user routes", () => {
  test("lists users with their role and without passwords", async () => {
    const response = await createTestApp().request("/v1/users");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [userJson] });
    expect(userJson.role).toBe("seller");
  });

  test("gets a user", async () => {
    const response = await createTestApp().request(`/v1/users/${user.id}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: userJson });
  });

  test("answers 404 for a user that does not exist", async () => {
    const response = await createTestApp().request(
      "/v1/users/10000000-0000-4000-8000-000000000099",
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: "USER_NOT_FOUND" } });
  });

  test("creates a user, trimming names, lowercasing the user name and hashing the password", async () => {
    const response = await send("/v1/users", "POST", newUser);

    expect(response.status).toBe(201);
    const body = (await response.json()) as { data: Record<string, unknown> };
    expect(body).toEqual({ data: userJson });
    expect(body.data).not.toHaveProperty("passwordHash");

    const stored = userRepo.insert.mock.lastCall![0];
    expect(stored).toMatchObject({
      firstName: "Ana",
      lastName: "López",
      userName: "ana",
      role: "seller",
    });
    expect(stored.passwordHash).not.toBe(newUser.password);
    expect(await Bun.password.verify(newUser.password, stored.passwordHash)).toBe(true);
  });

  test("rejects a short password, a short user name, a missing name and a role that can't be given", async () => {
    for (const body of [
      { ...newUser, password: "corta" },
      { ...newUser, userName: "ab" },
      { ...newUser, firstName: "   " },
      { ...newUser, role: undefined },
      { ...newUser, role: "super_admin" },
    ]) {
      const response = await send("/v1/users", "POST", body);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    }
  });

  test("answers 409 when the user name is taken on create", async () => {
    userRepo.insert.mockImplementationOnce(async () => undefined);
    const response = await send("/v1/users", "POST", newUser);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "USER_NAME_CONFLICT" } });
  });

  test("updates only the fields sent", async () => {
    const response = await send(`/v1/users/${user.id}`, "PATCH", { lastName: " Pérez " });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { ...userJson, lastName: "Pérez" } });
    expect(userRepo.update).toHaveBeenLastCalledWith(user.id, { lastName: "Pérez" });
  });

  test("hashes a new password on update and signs the user out everywhere", async () => {
    const response = await send(`/v1/users/${user.id}`, "PATCH", {
      password: "otra-contraseña-larga",
    });

    expect(response.status).toBe(200);
    const [, changes] = userRepo.update.mock.lastCall!;
    expect(await Bun.password.verify("otra-contraseña-larga", changes.passwordHash!)).toBe(true);
    expect(userRepo.revokeSessions).toHaveBeenLastCalledWith(user.id, undefined);
  });

  test("keeps the current session when someone changes their own password", async () => {
    const response = await send(`/v1/users/${actor.id}`, "PATCH", {
      password: "otra-contraseña-larga",
    });

    expect(response.status).toBe(200);
    expect(userRepo.revokeSessions).toHaveBeenLastCalledWith(actor.id, actorSessionId);
  });

  test("changes another user's role", async () => {
    const response = await send(`/v1/users/${user.id}`, "PATCH", { role: "admin" });

    expect(response.status).toBe(200);
    expect(userRepo.update).toHaveBeenLastCalledWith(user.id, { role: "admin" });
  });

  test("refuses to change your own role, but lets you send the one you have", async () => {
    const refused = await send(`/v1/users/${actor.id}`, "PATCH", { role: "seller" });
    expect(refused.status).toBe(409);
    expect(await refused.json()).toMatchObject({ error: { code: "CANNOT_CHANGE_OWN_ROLE" } });

    const unchanged = await send(`/v1/users/${actor.id}`, "PATCH", {
      role: "admin",
      firstName: "Luisa",
    });
    expect(unchanged.status).toBe(200);
  });

  test("refuses to make someone super admin", async () => {
    const response = await send(`/v1/users/${user.id}`, "PATCH", { role: "super_admin" });

    expect(response.status).toBe(400);
  });

  test("never edits the super admin", async () => {
    userRepo.update.mockClear();
    const response = await send(`/v1/users/${superAdmin.id}`, "PATCH", { firstName: "Otra" });

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: "SUPER_ADMIN_LOCKED" } });
    expect(userRepo.update).not.toHaveBeenCalled();
  });

  test("refuses a user name another user has", async () => {
    userRepo.userNameTaken.mockImplementationOnce(async () => true);
    const response = await send(`/v1/users/${user.id}`, "PATCH", { userName: "luis" });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "USER_NAME_CONFLICT" } });
  });

  test("answers 404 when updating a user that does not exist", async () => {
    userRepo.update.mockImplementationOnce(async () => undefined);
    const response = await send(`/v1/users/${user.id}`, "PATCH", { firstName: "Luis" });

    expect(response.status).toBe(404);
  });

  test("rejects an invalid user ID", async () => {
    userRepo.update.mockClear();
    const response = await send("/v1/users/not-a-uuid", "PATCH", { firstName: "Luis" });

    expect(response.status).toBe(400);
    expect(userRepo.update).not.toHaveBeenCalled();
  });

  test("deletes a user", async () => {
    const response = await createTestApp().request(`/v1/users/${user.id}`, { method: "DELETE" });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: userJson });
    expect(userRepo.delete).toHaveBeenLastCalledWith(user.id);
  });

  test("never deletes the super admin", async () => {
    userRepo.delete.mockClear();
    const response = await createTestApp().request(`/v1/users/${superAdmin.id}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: { code: "SUPER_ADMIN_LOCKED" } });
    expect(userRepo.delete).not.toHaveBeenCalled();
  });

  test("refuses to delete your own user", async () => {
    const response = await createTestApp().request(`/v1/users/${actor.id}`, { method: "DELETE" });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "CANNOT_DELETE_SELF" } });
  });

  test("refuses to delete a user who took or delivered orders", async () => {
    userRepo.delete.mockImplementationOnce(async () => ({ status: "in_use" }));
    const response = await createTestApp().request(`/v1/users/${user.id}`, { method: "DELETE" });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "USER_IN_USE" } });
  });

  test("answers 404 when deleting a user that does not exist", async () => {
    const response = await createTestApp().request(
      "/v1/users/10000000-0000-4000-8000-000000000099",
      { method: "DELETE" },
    );

    expect(response.status).toBe(404);
  });

  test("publishes the user operations in OpenAPI without the password hash", async () => {
    const response = await createTestApp().request("/v1/openapi.json");
    const document = (await response.json()) as {
      paths: Record<string, Record<string, unknown>>;
      components: { schemas: Record<string, { properties: Record<string, unknown> }> };
    };

    expect(document.paths["/v1/users"]?.get).toBeDefined();
    expect(document.paths["/v1/users"]?.post).toBeDefined();
    expect(document.paths["/v1/users/{userId}"]?.get).toBeDefined();
    expect(document.paths["/v1/users/{userId}"]?.patch).toBeDefined();
    expect(document.paths["/v1/users/{userId}"]?.delete).toBeDefined();
    expect(document.components.schemas.User?.properties).not.toHaveProperty("passwordHash");
  });
});
