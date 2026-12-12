import { Err, Ok, type Result } from "oxide.ts";

import type { Item } from "../entities/item.js";
import type { ItemRepo } from "../interfaces/item-repo.js";
import { ItemNotFoundError } from "./errors.js";

export async function getItemUseCase(
  itemId: string,
  deps: { itemRepo: ItemRepo },
): Promise<Result<Item, ItemNotFoundError>> {
  const item = await deps.itemRepo.findById(itemId);
  return item ? Ok(item) : Err(new ItemNotFoundError());
}
