import type { NextFunction, Request, Response } from "express";
import logger from "../logging/application-logging/logger";
import { ApplicationError } from "./application-error";

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof ApplicationError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
      detail: error.detail,
    });

    return;
  }

  logger.error({ err: error }, "Unhandled request error");

  res.status(500).json({
    success: false,
    message: "The requested operation could not be completed",
    detail: null,
  });
}
