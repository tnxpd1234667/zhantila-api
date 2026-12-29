import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";

export class ListingNotFoundError extends ApplicationError {
  constructor(message = "The requested listing was not found.") {
    super(message, { statusCode: 404, code: "LISTING_NOT_FOUND" });
  }
}

export class InvalidListingTransitionError extends ApplicationError {
  constructor(from: string | null, to: string) {
    super(`Cannot transition listing status from "${from ?? "none"}" to "${to}".`, {
      statusCode: 400,
      code: "INVALID_LISTING_TRANSITION",
    });
  }
}

export class ListingReadError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to retrieve listings.", {
      statusCode: 500,
      code: "LISTING_READ_FAILED",
      cause,
    });
  }
}

export class ListingCreationError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to create the listing.", {
      statusCode: 500,
      code: "LISTING_CREATION_FAILED",
      cause,
    });
  }
}

export class ListingUpdateError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to update the listing.", {
      statusCode: 500,
      code: "LISTING_UPDATE_FAILED",
      cause,
    });
  }
}

export class ListingDeletionError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to delete the listing.", {
      statusCode: 500,
      code: "LISTING_DELETION_FAILED",
      cause,
    });
  }
}

export class ListingStorageUnavailableError extends ApplicationError {
  constructor() {
    super(
      "Listing image storage is not configured on this server. Set S3_* environment variables.",
      { statusCode: 503, code: "LISTING_IMAGE_STORAGE_UNAVAILABLE" },
    );
  }
}
