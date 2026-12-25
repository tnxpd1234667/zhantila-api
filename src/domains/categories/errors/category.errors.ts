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

export class CategoryNotFoundError extends ApplicationError {
  constructor(message = "The requested category was not found.") {
    super(message, {
      statusCode: 404,
      code: "CATEGORY_NOT_FOUND",
    });
  }
}

export class CategoryUpdateError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to update the category.", {
      statusCode: 500,
      code: "CATEGORY_UPDATE_FAILED",
      cause,
    });
  }
}

export class CategoryDeletionError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to delete the category.", {
      statusCode: 500,
      code: "CATEGORY_DELETION_FAILED",
      cause,
    });
  }
}
