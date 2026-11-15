import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";

export class ShopCreationError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to create the shop.", {
      statusCode: 500,
      code: "SHOP_CREATION_FAILED",
      cause,
    });
  }
}

export class ShopNotFoundError extends ApplicationError {
  constructor(message = "The requested shop was not found.") {
    super(message, {
      statusCode: 404,
      code: "SHOP_NOT_FOUND",
    });
  }
}

export class ShopReadError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to retrieve shops.", {
      statusCode: 500,
      code: "SHOP_READ_FAILED",
      cause,
    });
  }
}

export class ShopUpdateError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to update the shop.", {
      statusCode: 500,
      code: "SHOP_UPDATE_FAILED",
      cause,
    });
  }
}

export class ShopDeletionError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to delete the shop.", {
      statusCode: 500,
      code: "SHOP_DELETION_FAILED",
      cause,
    });
  }
}
