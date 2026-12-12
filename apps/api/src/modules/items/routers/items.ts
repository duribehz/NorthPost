import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";

import { createSelectSchema } from "drizzle-zod";

import type { Executor } from "@/infrastructure/database/client.js";
import { items } from "@/infrastructure/database/schema/items.js";
import { errorSchema } from "@/infrastructure/http/contracts.js";
import { errorResponse } from "@/infrastructure/http/error-response.js";
import type { State } from "@/infrastructure/http/state.js";
import type { Item } from "../entities/item.js";
import { DrizzleItemRepo } from "../repositories/item-repo.js";
import { CreateItemRequest, createItemUseCase } from "../usecases/create-item.js";
import { deleteItemUseCase } from "../usecases/delete-item.js";
import { getItemUseCase } from "../usecases/get-item.js";
import { getItemsUseCase } from "../usecases/get-items.js";
import { UpdateItemRequest, updateItemUseCase } from "../usecases/update-item.js";

const ItemResponse = createSelectSchema(items, {
  price: (schema) => schema.describe("Price in integer cents."),
  createdAt: z.iso.datetime(),
}).openapi("Item");

const ItemIdParams = z.object({
  itemId: z.uuid().openapi({ param: { name: "itemId", in: "path" } }),
});

const ItemData = z.object({ data: ItemResponse });

export const itemsRouter = new OpenAPIHono<State>({
  defaultHook: (result, ctx) => {
    if (!result.success) {
      return ctx.json({ error: { code: "VALIDATION_ERROR", message: "Invalid request" } }, 400);
    }
  },
});

itemsRouter.openapi(
  createRoute({
    method: "get",
    path: "/",
    operationId: "getItems",
    tags: ["Items"],
    summary: "List items",
    responses: {
      200: {
        description: "Items",
        content: { "application/json": { schema: z.object({ data: z.array(ItemResponse) }) } },
      },
    },
  }),
  async (ctx) => {
    const allItems = await getItemsUseCase(itemDeps(ctx.get("db")));
    return ctx.json({ data: allItems.map(toItemResponse) }, 200);
  },
);

itemsRouter.openapi(
  createRoute({
    method: "get",
    path: "/{itemId}",
    operationId: "getItemsItemId",
    tags: ["Items"],
    summary: "Get an item",
    request: { params: ItemIdParams },
    responses: {
      200: { description: "Item", content: { "application/json": { schema: ItemData } } },
      400: {
        description: "Invalid item ID",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "Item not found",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { itemId } = ctx.req.valid("param");
    const result = await getItemUseCase(itemId, itemDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toItemResponse(result.unwrap()) }, 200);
  },
);

itemsRouter.openapi(
  createRoute({
    method: "post",
    path: "/",
    operationId: "postItems",
    tags: ["Items"],
    summary: "Create an item",
    request: {
      body: { required: true, content: { "application/json": { schema: CreateItemRequest } } },
    },
    responses: {
      201: { description: "Item created", content: { "application/json": { schema: ItemData } } },
      400: {
        description: "Invalid request body",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "Item name already exists",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const result = await createItemUseCase(ctx.req.valid("json"), itemDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toItemResponse(result.unwrap()) }, 201);
  },
);

itemsRouter.openapi(
  createRoute({
    method: "patch",
    path: "/{itemId}",
    operationId: "patchItemsItemId",
    tags: ["Items"],
    summary: "Update an item",
    request: {
      params: ItemIdParams,
      body: { required: true, content: { "application/json": { schema: UpdateItemRequest } } },
    },
    responses: {
      200: { description: "Item updated", content: { "application/json": { schema: ItemData } } },
      400: {
        description: "Invalid request",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "Item not found",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "Item name already exists",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { itemId } = ctx.req.valid("param");
    const result = await updateItemUseCase(itemId, ctx.req.valid("json"), itemDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toItemResponse(result.unwrap()) }, 200);
  },
);

itemsRouter.openapi(
  createRoute({
    method: "delete",
    path: "/{itemId}",
    operationId: "deleteItemsItemId",
    tags: ["Items"],
    summary: "Delete an item that no order uses",
    request: { params: ItemIdParams },
    responses: {
      200: { description: "Item deleted", content: { "application/json": { schema: ItemData } } },
      400: {
        description: "Invalid item ID",
        content: { "application/json": { schema: errorSchema } },
      },
      404: {
        description: "Item not found",
        content: { "application/json": { schema: errorSchema } },
      },
      409: {
        description: "Item is used by one or more orders",
        content: { "application/json": { schema: errorSchema } },
      },
    },
  }),
  async (ctx) => {
    const { itemId } = ctx.req.valid("param");
    const result = await deleteItemUseCase(itemId, itemDeps(ctx.get("db")));
    if (result.isErr()) {
      const { body, status } = errorResponse(result.unwrapErr());
      return ctx.json(body, status);
    }
    return ctx.json({ data: toItemResponse(result.unwrap()) }, 200);
  },
);

function toItemResponse(item: Item) {
  return { ...item, createdAt: item.createdAt.toISOString() };
}

function itemDeps(db: Executor) {
  return { itemRepo: new DrizzleItemRepo(db) };
}
