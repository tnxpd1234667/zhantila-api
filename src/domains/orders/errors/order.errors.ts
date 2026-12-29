import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";

export class OrderNotFoundError extends ApplicationError {
  constructor(message = "Order not found.") {
    super(message, { statusCode: 404, code: "ORDER_NOT_FOUND" });
  }
}

export class InvalidOrderTransitionError extends ApplicationError {
  constructor(from: string, to: string) {
    super(`Cannot transition order from "${from}" to "${to}".`, {
      statusCode: 409,
      code: "INVALID_ORDER_TRANSITION",
    });
  }
}

export class InsufficientStockError extends ApplicationError {
  constructor(listingTitle: string, available: number, requested: number) {
    super(
      `Insufficient stock for "${listingTitle}": requested ${requested}, available ${available}.`,
      { statusCode: 409, code: "INSUFFICIENT_STOCK" },
    );
  }
}

export class MixedShopOrderError extends ApplicationError {
  constructor() {
    super("All items in a single order must belong to the same shop.", {
      statusCode: 400,
      code: "MIXED_SHOP_ORDER",
    });
  }
}

export class PaymentProviderUnavailableError extends ApplicationError {
  constructor(
    message = "Payment provider (Chapa) is not configured. Set CHAPA_SECRET_KEY to enable payments.",
  ) {
    super(message, { statusCode: 503, code: "PAYMENT_PROVIDER_UNAVAILABLE" });
  }
}

export class PaymentAttemptNotFoundError extends ApplicationError {
  constructor() {
    super("Payment attempt not found.", {
      statusCode: 404,
      code: "PAYMENT_ATTEMPT_NOT_FOUND",
    });
  }
}
