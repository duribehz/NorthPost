import { describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import { errorHandler } from "@/infrastructure/http/error-handler.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import type { Branch, NewBranch } from "../entities/branch.js";
import type { BranchRepo, DeleteBranchOutcome } from "../interfaces/branch-repo.js";

const branch: Branch = {
  id: "10000000-0000-4000-8000-000000000001",
  name: "Centro",
};

// Only the Drizzle repo is replaced: the routes run the real use cases and entity rules.
const branchRepo = {
  findAll: mock(async () => [branch]),
  findById: mock(async (id: string): Promise<Branch | undefined> =>
    id === branch.id ? branch : undefined,
  ),
  insert: mock(async (data: NewBranch): Promise<Branch | undefined> => ({ ...branch, ...data })),
  nameTaken: mock(async (_name: string, _exceptId: string) => false),
  update: mock(async (id: string, changes: NewBranch): Promise<Branch | undefined> => ({
    id,
    ...changes,
  })),
  delete: mock(async (_id: string): Promise<DeleteBranchOutcome> => ({
    status: "deleted",
    branch,
  })),
} satisfies BranchRepo;

mock.module("../repositories/branch-repo.js", () => ({
  DrizzleBranchRepo: function () {
    return branchRepo;
  },
}));

const { branchesRouter } = await import("../routers/branches.js");

function createTestApp() {
  const app = new OpenAPIHono<State>();

  app.onError(errorHandler);
  app.route("/v1/branches", branchesRouter);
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

describe("branch routes", () => {
  test("lists branches", async () => {
    const response = await createTestApp().request("/v1/branches");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [branch] });
  });

  test("gets a branch", async () => {
    const response = await createTestApp().request(`/v1/branches/${branch.id}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: branch });
  });

  test("answers 404 for a branch that does not exist", async () => {
    const response = await createTestApp().request(
      "/v1/branches/10000000-0000-4000-8000-000000000099",
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: "BRANCH_NOT_FOUND" } });
  });

  test("creates a branch with a trimmed name", async () => {
    const response = await send("/v1/branches", "POST", { name: "  Centro  " });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: branch });
    expect(branchRepo.insert).toHaveBeenLastCalledWith({ name: "Centro" });
  });

  test("rejects an empty name", async () => {
    const response = await send("/v1/branches", "POST", { name: "   " });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
  });

  test("answers 409 when the name is taken on create", async () => {
    branchRepo.insert.mockImplementationOnce(async () => undefined);
    const response = await send("/v1/branches", "POST", { name: "Centro" });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "BRANCH_NAME_CONFLICT" } });
  });

  test("renames a branch", async () => {
    const response = await send(`/v1/branches/${branch.id}`, "PATCH", { name: " Norte " });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: { id: branch.id, name: "Norte" } });
    expect(branchRepo.update).toHaveBeenLastCalledWith(branch.id, { name: "Norte" });
  });

  test("refuses a name another branch has", async () => {
    branchRepo.nameTaken.mockImplementationOnce(async () => true);
    const response = await send(`/v1/branches/${branch.id}`, "PATCH", { name: "Norte" });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "BRANCH_NAME_CONFLICT" } });
  });

  test("answers 404 when renaming a branch that does not exist", async () => {
    branchRepo.update.mockImplementationOnce(async () => undefined);
    const response = await send(`/v1/branches/${branch.id}`, "PATCH", { name: "Norte" });

    expect(response.status).toBe(404);
  });

  test("rejects an invalid branch ID", async () => {
    branchRepo.update.mockClear();
    const response = await send("/v1/branches/not-a-uuid", "PATCH", { name: "Norte" });

    expect(response.status).toBe(400);
    expect(branchRepo.update).not.toHaveBeenCalled();
  });

  test("deletes a branch", async () => {
    const response = await createTestApp().request(`/v1/branches/${branch.id}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: branch });
    expect(branchRepo.delete).toHaveBeenLastCalledWith(branch.id);
  });

  test("refuses to delete a branch that has orders", async () => {
    branchRepo.delete.mockImplementationOnce(async () => ({ status: "in_use" }));
    const response = await createTestApp().request(`/v1/branches/${branch.id}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "BRANCH_IN_USE" } });
  });

  test("answers 404 when deleting a branch that does not exist", async () => {
    branchRepo.delete.mockImplementationOnce(async () => ({ status: "not_found" }));
    const response = await createTestApp().request(`/v1/branches/${branch.id}`, {
      method: "DELETE",
    });

    expect(response.status).toBe(404);
  });

  test("publishes the branch operations in OpenAPI", async () => {
    const response = await createTestApp().request("/v1/openapi.json");
    const document = (await response.json()) as {
      paths: Record<string, Record<string, unknown>>;
    };

    expect(document.paths["/v1/branches"]?.get).toBeDefined();
    expect(document.paths["/v1/branches"]?.post).toBeDefined();
    expect(document.paths["/v1/branches/{branchId}"]?.get).toBeDefined();
    expect(document.paths["/v1/branches/{branchId}"]?.patch).toBeDefined();
    expect(document.paths["/v1/branches/{branchId}"]?.delete).toBeDefined();
  });
});
