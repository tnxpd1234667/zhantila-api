import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../shared/types/response";
import { UnauthorizedError } from "../../users/errors/user.errors";
import type { CreateLocationRequest } from "../request-schemas/createLocationRequests.schema";
import type { CreateLocationRequestsResponse } from "../response-schemas/createLocationRequests.schema";
import type { CreateLocationRequestsService } from "../services/createLocationRequests.service";

export class CreateLocationRequestsController {
  constructor(
    private readonly createLocationRequestsService: CreateLocationRequestsService,
  ) {}

  async createLocationRequest(
    req: Request,
    res: Response<ApiResponse<CreateLocationRequestsResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const body = req.validated?.body as CreateLocationRequest | undefined;

      if (!body) {
        throw new ApplicationError("Invalid request body.", {
          statusCode: 400,
          code: "INVALID_BODY",
        });
      }

      const createdRequest =
        await this.createLocationRequestsService.createLocationRequest(
          userId,
          body,
        );

      res.status(201).json({
        success: true,
        message: "Location request created successfully.",
        data: createdRequest,
      });
    } catch (error) {
      next(error);
    }
  }
}
