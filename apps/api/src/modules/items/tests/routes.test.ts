import { describe, expect, mock, test } from "bun:test";
import { OpenAPIHono } from "@hono/zod-openapi";

import { errorHandler } from "@/infrastructure/http/error-handler.js";
import { configureOpenApi } from "@/infrastructure/http/openapi.js";
import type { State } from "@/infrastructure/http/state.js";
import type { Item, NewItem } from "../entities/item.js";
import type { DeleteItemOutcome, ItemRepo } from "../interfaces/item-repo.js";

const createdAt = new Date("2026-12-12T12:00:00.000Z");

const item: Item = {
  id: "10000000-0000-4000-8000-000000000001",
  name: "Pastel de chocolate",
  price: 45000,
  createdAt,
};

const itemJson = { ...item, createdAt: createdAt.toISOString() };

// Only the Drizzle repo is replaced: the routes run the real use cases and entity rules.
const itemRepo = {
  findAll: mock(async () => [item]),
  findById: mock(async (id: string): Promise<Item | undefined> =>
    id === item.id ? item : undefined,
  ),
  insert: mock(async (data: NewItem): Promise<Item | undefined> => ({ ...item, ...data })),
  nameTaken: mock(async (_name: string, _exceptId: string) => false),
  update: mock(async (id: string, changes: NewItem): Promise<Item | undefined> => ({
    id,
    ...changes,
    createdAt,
  })),
  delete: mock(async (_id: string): Promise<DeleteItemOutcome> => ({ status: "deleted", item })),
} satisfies ItemRepo;

mock.module("../repositories/item-repo.js", () => ({
  DrizzleItemRepo: function () {
    return itemRepo;
  },
}));

const { itemsRouter } = await import("../routers/items.js");

function createTestApp() {
  const app = new OpenAPIHono<State>();

  app.onError(errorHandler);
  app.route("/v1/items", itemsRouter);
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

describe("item routes", () => {
  test("lists items", async () => {
    const response = await createTestApp().request("/v1/items");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: [itemJson] });
  });

  test("gets an item", async () => {
    const response = await createTestApp().request(`/v1/items/${item.id}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: itemJson });
  });

  test("answers 404 for an item that does not exist", async () => {
    const response = await createTestApp().request(
      "/v1/items/10000000-0000-4000-8000-000000000099",
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({ error: { code: "ITEM_NOT_FOUND" } });
  });

  test("creates an item with a trimmed name", async () => {
    const response = await send("/v1/items", "POST", {
      name: "  Pastel de chocolate  ",
      price: 45000,
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: itemJson });
    expect(itemRepo.insert).toHaveBeenLastCalledWith({ name: "Pastel de chocolate", price: 45000 });
  });

  test("rejects an empty name, a negative price and a fractional price", async () => {
    for (const body of [
      { name: "   ", price: 100 },
      { name: "Galleta", price: -1 },
      { name: "Galleta", price: 10.5 },
    ]) {
      const response = await send("/v1/items", "POST", body);
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: "VALIDATION_ERROR" } });
    }
  });

  test("answers 409 when the name is taken on create", async () => {
    itemRepo.insert.mockImplementationOnce(async () => undefined);
    const response = await send("/v1/items", "POST", { name: "Pastel de chocolate", price: 1 });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "ITEM_NAME_CONFLICT" } });
  });

  test("updates an item", async () => {
    const response = await send(`/v1/items/${item.id}`, "PATCH", { name: " Flan ", price: 12000 });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      data: { ...itemJson, name: "Flan", price: 12000 },
    });
    expect(itemRepo.update).toHaveBeenLastCalledWith(item.id, { name: "Flan", price: 12000 });
  });

  test("refuses a name another item has", async () => {
    itemRepo.nameTaken.mockImplementationOnce(async () => true);
    const response = await send(`/v1/items/${item.id}`, "PATCH", { name: "Flan", price: 1 });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "ITEM_NAME_CONFLICT" } });
  });

  test("answers 404 when updating an item that does not exist", async () => {
    itemRepo.update.mockImplementationOnce(async () => undefined);
    const response = await send(`/v1/items/${item.id}`, "PATCH", { name: "Flan", price: 1 });

    expect(response.status).toBe(404);
  });

  test("rejects an invalid item ID", async () => {
    itemRepo.update.mockClear();
    const response = await send("/v1/items/not-a-uuid", "PATCH", { name: "Flan", price: 1 });

    expect(response.status).toBe(400);
    expect(itemRepo.update).not.toHaveBeenCalled();
  });

  test("deletes an item", async () => {
    const response = await createTestApp().request(`/v1/items/${item.id}`, { method: "DELETE" });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: itemJson });
    expect(itemRepo.delete).toHaveBeenLastCalledWith(item.id);
  });

  test("refuses to delete an item an order uses", async () => {
    itemRepo.delete.mockImplementationOnce(async () => ({ status: "in_use" }));
    const response = await createTestApp().request(`/v1/items/${item.id}`, { method: "DELETE" });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "ITEM_IN_USE" } });
  });

  test("answers 404 when deleting an item that does not exist", async () => {
    itemRepo.delete.mockImplementationOnce(async () => ({ status: "not_found" }));
    const response = await createTestApp().request(`/v1/items/${item.id}`, { method: "DELETE" });

    expect(response.status).toBe(404);
  });

  test("publishes the item operations in OpenAPI", async () => {
    const response = await createTestApp().request("/v1/openapi.json");
    const document = (await response.json()) as {
      paths: Record<string, Record<string, unknown>>;
    };

    expect(document.paths["/v1/items"]?.get).toBeDefined();
    expect(document.paths["/v1/items"]?.post).toBeDefined();
    expect(document.paths["/v1/items/{itemId}"]?.get).toBeDefined();
    expect(document.paths["/v1/items/{itemId}"]?.patch).toBeDefined();
    expect(document.paths["/v1/items/{itemId}"]?.delete).toBeDefined();
  });
});
