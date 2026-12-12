import { Err, Ok, type Result } from "oxide.ts";

const MAX_NAME_LENGTH = 200;

/** Something a branch sells, e.g. "Pastel de chocolate". */
export type Item = {
  id: string;
  name: string;
  /** Price in integer cents. */
  price: number;
  createdAt: Date;
};

export type NewItem = Pick<Item, "name" | "price">;

// Rules: an item has a name of 1 to 200 characters, trimmed, and a price that is a
// nonnegative whole number of cents.

export class InvalidItemNameError extends Error {
  readonly code = "INVALID_ITEM_NAME";
  readonly kind = "invalid";
  constructor() {
    super(`Item name must have between 1 and ${MAX_NAME_LENGTH} characters`);
  }
}

export class InvalidItemPriceError extends Error {
  readonly code = "INVALID_ITEM_PRICE";
  readonly kind = "invalid";
  constructor() {
    super("Item price must be a nonnegative whole number of cents");
  }
}

export type ItemRuleError = InvalidItemNameError | InvalidItemPriceError;

export function createItem(data: NewItem): Result<NewItem, ItemRuleError> {
  const name = data.name.trim();
  if (name.length === 0 || name.length > MAX_NAME_LENGTH) return Err(new InvalidItemNameError());

  if (!Number.isSafeInteger(data.price) || data.price < 0) {
    return Err(new InvalidItemPriceError());
  }

  return Ok({ name, price: data.price });
}
