import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";

export class CategoryCreationError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to create the category.", {
      statusCode: 500,
      code: "CATEGORY_CREATION_FAILED",
      cause,
    });
  }
}

export class InvalidCategoryVisibilityError extends ApplicationError {
  constructor(
    message = "A category associated with a shop cannot be public.",
  ) {
    super(message, {
      statusCode: 400,
      code: "INVALID_CATEGORY_VISIBILITY",
    });
  }
}
