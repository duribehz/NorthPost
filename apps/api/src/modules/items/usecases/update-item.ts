import { Err, Ok, type Result } from "oxide.ts";

import { createItem, type Item, type ItemRuleError } from "../entities/item.js";
import type { ItemRepo } from "../interfaces/item-repo.js";
import { CreateItemRequest } from "./create-item.js";
import { ItemNameConflictError, ItemNotFoundError } from "./errors.js";

export const UpdateItemRequest = CreateItemRequest.openapi("UpdateItem");

export type UpdateItemRequest = CreateItemRequest;

export type UpdateItemError = ItemRuleError | ItemNameConflictError | ItemNotFoundError;

/** Changes an item's name and price. Orders already taken keep the price they were taken at. */
export async function updateItemUseCase(
  itemId: string,
  data: UpdateItemRequest,
  deps: { itemRepo: ItemRepo },
): Promise<Result<Item, UpdateItemError>> {
  const changes = createItem(data);
  if (changes.isErr()) return changes;

  const item = changes.unwrap();
  if (await deps.itemRepo.nameTaken(item.name, itemId)) return Err(new ItemNameConflictError());

  const updated = await deps.itemRepo.update(itemId, item);
  return updated ? Ok(updated) : Err(new ItemNotFoundError());
}
