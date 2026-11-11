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
