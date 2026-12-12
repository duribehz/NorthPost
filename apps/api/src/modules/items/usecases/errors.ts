/** Errors more than one item use case returns. */

export class ItemNotFoundError extends Error {
  readonly code = "ITEM_NOT_FOUND";
  readonly kind = "not_found";
  constructor() {
    super("Item not found");
  }
}

export class ItemNameConflictError extends Error {
  readonly code = "ITEM_NAME_CONFLICT";
  readonly kind = "conflict";
  constructor() {
    super("An item with this name already exists");
  }
}
