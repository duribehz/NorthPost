import { z } from "@hono/zod-openapi";
import { Err, Ok, type Result } from "oxide.ts";

import { moneyCentsSchema } from "@/infrastructure/http/contracts.js";
import { createItem, type Item, type ItemRuleError } from "../entities/item.js";
import type { ItemRepo } from "../interfaces/item-repo.js";
import { ItemNameConflictError } from "./errors.js";

export const CreateItemRequest = z
  .object({
    name: z.string().trim().min(1).max(200),
    price: moneyCentsSchema,
  })
  .openapi("CreateItem");

export type CreateItemRequest = z.infer<typeof CreateItemRequest>;

export type CreateItemError = ItemRuleError | ItemNameConflictError;

export async function createItemUseCase(
  data: CreateItemRequest,
  deps: { itemRepo: ItemRepo },
): Promise<Result<Item, CreateItemError>> {
  const item = createItem(data);
  if (item.isErr()) return item;

  const created = await deps.itemRepo.insert(item.unwrap());
  return created ? Ok(created) : Err(new ItemNameConflictError());
}
