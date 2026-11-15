import { ApplicationError } from "../../../../cross-cutting/error_handling/application-error";

export class ShopFollowCreationError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to follow the shop.", {
      statusCode: 500,
      code: "SHOP_FOLLOW_CREATION_FAILED",
      cause,
    });
  }
}

export class ShopAlreadyFollowedError extends ApplicationError {
  constructor(message = "You already follow this shop.") {
    super(message, {
      statusCode: 409,
      code: "SHOP_ALREADY_FOLLOWED",
    });
  }
}

export class ShopFollowReadError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to retrieve shop follows.", {
      statusCode: 500,
      code: "SHOP_FOLLOW_READ_FAILED",
      cause,
    });
  }
}

export class ShopFollowDeletionError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to remove the shop follow.", {
      statusCode: 500,
      code: "SHOP_FOLLOW_DELETION_FAILED",
      cause,
    });
  }
}
