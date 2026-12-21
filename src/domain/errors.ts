export type ErrorCode =
  | "DIET_VIOLATION"
  | "ALLERGEN"
  | "RESTAURANT_CLOSED"
  | "DIFFERENT_RESTAURANT"
  | "NOT_FOUND"
  | "EMPTY_CART"
  | "INVALID_CONFIRMATION"
  | "CONFIRMATION_EXPIRED"
  | "CONFIRMATION_USED"
  | "CART_CHANGED"
  | "HIGH_VALUE_NOT_CONFIRMED"
  | "OVER_BUDGET_NOT_CONFIRMED"
  | "CANNOT_CANCEL"
  | "INVALID_QUANTITY"
  | "GROUP_EXPIRED"
  | "BAD_NAME";

export class DomainError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DomainError";
  }
}
