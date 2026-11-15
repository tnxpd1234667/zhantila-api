import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";

export class UserAlreadyExistsError extends ApplicationError {
  constructor(
    message = "A user with this identity already exists. Please log in instead.",
  ) {
    super(message, {
      statusCode: 409,
      code: "USER_ALREADY_EXISTS",
    });
  }
}

export class UserNotFoundError extends ApplicationError {
  constructor(
    message = "No Zhantila account was found for this identity. Please register.",
  ) {
    super(message, {
      statusCode: 404,
      code: "USER_NOT_FOUND",
    });
  }
}

export class UnauthorizedError extends ApplicationError {
  constructor(message = "Authentication is required.") {
    super(message, {
      statusCode: 401,
      code: "UNAUTHORIZED",
    });
  }
}

export class ForbiddenError extends ApplicationError {
  constructor(
    message = "You do not have permission to perform this action.",
  ) {
    super(message, {
      statusCode: 403,
      code: "FORBIDDEN",
    });
  }
}

export class CustomerRoleNotFoundError extends ApplicationError {
  constructor() {
    super("The customer platform role is not configured.", {
      statusCode: 500,
      code: "CUSTOMER_ROLE_NOT_FOUND",
    });
  }
}

export class SessionCreationError extends ApplicationError {
  constructor(cause?: unknown) {
    super(
      "Your account was created, but a session could not be created. Please log in.",
      {
        statusCode: 503,
        code: "SESSION_CREATION_FAILED",
        cause,
      },
    );
  }
}

export class InvalidIdentityError extends ApplicationError {
  constructor(message: string) {
    super(message, {
      statusCode: 400,
      code: "INVALID_IDENTITY",
    });
  }
}

export class UserRoleAssignmentNotFoundError extends ApplicationError {
  constructor(message = "The user role assignment was not found.") {
    super(message, {
      statusCode: 404,
      code: "USER_ROLE_ASSIGNMENT_NOT_FOUND",
    });
  }
}

export class UserUpdateError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to update the user profile.", {
      statusCode: 500,
      code: "USER_UPDATE_FAILED",
      cause,
    });
  }
}

export class UserRoleUpdateError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to update the user role.", {
      statusCode: 500,
      code: "USER_ROLE_UPDATE_FAILED",
      cause,
    });
  }
}

export class UserDeletionError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to delete the user.", {
      statusCode: 500,
      code: "USER_DELETION_FAILED",
      cause,
    });
  }
}

export class UserRoleDeletionError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to delete the user role assignment.", {
      statusCode: 500,
      code: "USER_ROLE_DELETION_FAILED",
      cause,
    });
  }
}

export class UserReadError extends ApplicationError {
  constructor(cause?: unknown) {
    super("Unable to retrieve users.", {
      statusCode: 500,
      code: "USER_READ_FAILED",
      cause,
    });
  }
}
