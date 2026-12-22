import { ApplicationError } from "../../../../cross-cutting/error_handling/application-error";

export class ListingImageNotFoundError extends ApplicationError {
  constructor(message = "The requested listing image was not found.") {
    super(message, {
      statusCode: 404,
      code: "LISTING_IMAGE_NOT_FOUND",
    });
  }
}

export class ListingImageValidationError extends ApplicationError {
  constructor(message: string, detail?: unknown) {
    super(message, {
      statusCode: 400,
      code: "LISTING_IMAGE_VALIDATION_FAILED",
      detail,
    });
  }
}

export class ListingImageReadError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to retrieve the listing images.", {
      statusCode: 500,
      code: "LISTING_IMAGE_READ_FAILED",
      cause,
    });
  }
}

export class ListingImageUploadError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to upload the listing images.", {
      statusCode: 500,
      code: "LISTING_IMAGE_UPLOAD_FAILED",
      cause,
    });
  }
}

export class ListingImagePersistenceError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to save the listing image metadata.", {
      statusCode: 500,
      code: "LISTING_IMAGE_PERSISTENCE_FAILED",
      cause,
    });
  }
}

export class ListingImageDeletionError extends ApplicationError {
  constructor(
    cause?: unknown,
    message = "Unable to delete the listing image.",
  ) {
    super(message, {
      statusCode: 500,
      code: "LISTING_IMAGE_DELETION_FAILED",
      cause,
    });
  }
}

export class ListingImageStorageMismatchError extends ApplicationError {
  constructor(message = "The listing image metadata and stored object are inconsistent.") {
    super(message, {
      statusCode: 500,
      code: "LISTING_IMAGE_STORAGE_MISMATCH",
    });
  }
}
