import type { NextFunction, Request, RequestHandler, Response } from "express";
import { ZodError, type ZodType } from "zod";
import { ApplicationError } from "../error_handling/application-error";

export interface ValidatedRequestData {
  body?: unknown;
  query?: unknown;
  params?: unknown;
}

declare module "express-serve-static-core" {
  interface Request {
    validated?: ValidatedRequestData;
  }
}

export interface ValidationSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

export function validate(schemas: ValidationSchemas): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction) => {
    try {
      const validated: ValidatedRequestData = {};

      if (schemas.body) {
        validated.body = schemas.body.parse(req.body);
      }

      if (schemas.query) {
        validated.query = schemas.query.parse(req.query);
      }

      if (schemas.params) {
        validated.params = schemas.params.parse(req.params);
      }

      req.validated = validated;

      next();
    } catch (error) {
      if (error instanceof ZodError) {
        next(
          new ApplicationError("Validation error", {
            statusCode: 400,
            code: "VALIDATION_ERROR",
            detail: error.issues.map((issue) => ({
              path: issue.path.join("."),
              message: issue.message,
            })),
          }),
        );

        return;
      }

      next(error);
    }
  };
}
