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
  createdAt,
};

const userJson = { ...user, createdAt: createdAt.toISOString() };

// Only the Drizzle repo is replaced: the routes run the real use cases and password hashing.
const userRepo = {
  findAll: mock(async () => [user]),
  findById: mock(async (id: string): Promise<UserProfile | undefined> =>
    id === user.id ? user : undefined,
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
};

describe("user routes", () => {
  test("lists users without passwords", async () => {
    const response = await createTestApp().request("/v1/users");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [userJson] });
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
    expect(stored).toMatchObject({ firstName: "Ana", lastName: "López", userName: "ana" });
    expect(stored.passwordHash).not.toBe(newUser.password);
    expect(await Bun.password.verify(newUser.password, stored.passwordHash)).toBe(true);
  });

  test("rejects a short password, a short user name and a missing name", async () => {
    for (const body of [
      { ...newUser, password: "corta" },
      { ...newUser, userName: "ab" },
      { ...newUser, firstName: "   " },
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

  test("hashes a new password on update", async () => {
    const response = await send(`/v1/users/${user.id}`, "PATCH", {
      password: "otra-contraseña-larga",
    });

    expect(response.status).toBe(200);
    const [, changes] = userRepo.update.mock.lastCall!;
    expect(await Bun.password.verify("otra-contraseña-larga", changes.passwordHash!)).toBe(true);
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

  test("refuses to delete a user who took or delivered orders", async () => {
    userRepo.delete.mockImplementationOnce(async () => ({ status: "in_use" }));
    const response = await createTestApp().request(`/v1/users/${user.id}`, { method: "DELETE" });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "USER_IN_USE" } });
  });

  test("answers 404 when deleting a user that does not exist", async () => {
    userRepo.delete.mockImplementationOnce(async () => ({ status: "not_found" }));
    const response = await createTestApp().request(`/v1/users/${user.id}`, { method: "DELETE" });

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
