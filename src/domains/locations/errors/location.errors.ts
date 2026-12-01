import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";

export class LocationReadError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to retrieve locations.", {
      statusCode: 500,
      code: "LOCATION_READ_FAILED",
      cause,
    });
  }
}

export class LocationCreationError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to create the location.", {
      statusCode: 500,
      code: "LOCATION_CREATION_FAILED",
      cause,
    });
  }
}

export class LocationUpdateError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to update the location.", {
      statusCode: 500,
      code: "LOCATION_UPDATE_FAILED",
      cause,
    });
  }
}

export class LocationDeletionError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to delete the location.", {
      statusCode: 500,
      code: "LOCATION_DELETION_FAILED",
      cause,
    });
  }
}

export class LocationNotFoundError extends ApplicationError {
  constructor(message = "The requested location was not found.") {
    super(message, {
      statusCode: 404,
      code: "LOCATION_NOT_FOUND",
    });
  }
}

export class LocationCountryCodeMismatchError extends ApplicationError {
  constructor() {
    super("The parent location country code does not match.", {
      statusCode: 400,
      code: "LOCATION_COUNTRY_CODE_MISMATCH",
    });
  }
}

export class InvalidLocationHierarchyError extends ApplicationError {
  constructor(message = "The requested parent-child location relationship is invalid.") {
    super(message, {
      statusCode: 400,
      code: "INVALID_LOCATION_HIERARCHY",
    });
  }
}
