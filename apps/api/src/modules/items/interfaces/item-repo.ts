import type { Item, NewItem } from "../entities/item.js";

/** What deleting an item ended in. */
export type DeleteItemOutcome =
  | { status: "deleted"; item: Item }
  | { status: "not_found" }
  /** An order uses the item. */
  | { status: "in_use" };

export interface ItemRepo {
  /** All items, ordered by name. */
  findAll(): Promise<Item[]>;
  findById(id: string): Promise<Item | undefined>;
  /** Stores a new item. Returns undefined, storing nothing, when the name is taken. */
  insert(item: NewItem): Promise<Item | undefined>;
  /** Whether another item than `exceptId` already has `name`. */
  nameTaken(name: string, exceptId: string): Promise<boolean>;
  /** Returns undefined when the item does not exist. */
  update(id: string, changes: NewItem): Promise<Item | undefined>;
  delete(id: string): Promise<DeleteItemOutcome>;
}
