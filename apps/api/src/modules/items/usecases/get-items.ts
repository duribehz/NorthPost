import type { Item } from "../entities/item.js";
import type { ItemRepo } from "../interfaces/item-repo.js";

export function getItemsUseCase(deps: { itemRepo: ItemRepo }): Promise<Item[]> {
  return deps.itemRepo.findAll();
}
