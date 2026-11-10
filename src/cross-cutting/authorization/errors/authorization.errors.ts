import { ApplicationError } from "../../error_handling/application-error";

export class RoleNotFoundError extends ApplicationError {
  constructor(message = "The requested platform role was not found.") {
    super(message, {
      statusCode: 404,
      code: "ROLE_NOT_FOUND",
    });
  }
}
