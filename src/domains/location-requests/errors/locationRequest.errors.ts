import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";

export class LocationRequestNotFoundError extends ApplicationError {
  constructor(message = "The requested location request was not found.") {
    super(message, {
      statusCode: 404,
      code: "LOCATION_REQUEST_NOT_FOUND",
    });
  }
}

export class LocationRequestCreationError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to create the location request.", {
      statusCode: 500,
      code: "LOCATION_REQUEST_CREATION_FAILED",
      cause,
    });
  }
}

export class LocationRequestReadError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to retrieve location requests.", {
      statusCode: 500,
      code: "LOCATION_REQUEST_READ_FAILED",
      cause,
    });
  }
}

export class LocationRequestUpdateError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to update the location request.", {
      statusCode: 500,
      code: "LOCATION_REQUEST_UPDATE_FAILED",
      cause,
    });
  }
}

export class LocationRequestDeletionError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to delete the location request.", {
      statusCode: 500,
      code: "LOCATION_REQUEST_DELETION_FAILED",
      cause,
    });
  }
}
