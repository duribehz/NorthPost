import { Err, Ok, type Result } from "oxide.ts";

import type { Item } from "../entities/item.js";
import type { ItemRepo } from "../interfaces/item-repo.js";
import { ItemNotFoundError } from "./errors.js";

export class ItemInUseError extends Error {
  readonly code = "ITEM_IN_USE";
  readonly kind = "conflict";
  constructor() {
    super("The item is used by one or more orders");
  }
}

export type DeleteItemError = ItemInUseError | ItemNotFoundError;

/** Deletes an item, but only when no order uses it. */
export async function deleteItemUseCase(
  itemId: string,
  deps: { itemRepo: ItemRepo },
): Promise<Result<Item, DeleteItemError>> {
  const outcome = await deps.itemRepo.delete(itemId);
  switch (outcome.status) {
    case "deleted":
      return Ok(outcome.item);
    case "not_found":
      return Err(new ItemNotFoundError());
    case "in_use":
      return Err(new ItemInUseError());
  }
}
