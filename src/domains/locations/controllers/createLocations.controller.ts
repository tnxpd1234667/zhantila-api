import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../shared/types/response";
import { UnauthorizedError } from "../../users/errors/user.errors";
import type { CreateLocation } from "../request-schemas/createLocations.schema";
import type { CreateLocationResponse } from "../response-schemas/createLocations.schema";
import type { CreateLocationsService } from "../services/createLocations.service";

export class CreateLocationsController {
  constructor(
    private readonly createLocationsService: CreateLocationsService,
  ) {}

  async createLocation(
    req: Request,
    res: Response<ApiResponse<CreateLocationResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const body = req.validated?.body as CreateLocation | undefined;

      if (!body) {
        throw new ApplicationError("Invalid request body.", {
          statusCode: 400,
          code: "INVALID_BODY",
        });
      }

      const location =
        await this.createLocationsService.createLocation(userId, body);

      res.status(201).json({
        success: true,
        message: "Location created successfully.",
        data: location,
      });
    } catch (error) {
      next(error);
    }
  }
}
