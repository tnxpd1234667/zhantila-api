import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../shared/types/response";
import { UnauthorizedError } from "../../users/errors/user.errors";
import type { GetOneLocation } from "../request-schemas/getLocations.schema";
import type { UpdateLocation } from "../request-schemas/updateLocations.schema";
import type { UpdateLocationResponse } from "../response-schemas/updateLocations.schema";
import type { UpdateLocationsService } from "../services/updateLocations.service";

export class UpdateLocationsController {
  constructor(
    private readonly updateLocationsService: UpdateLocationsService,
  ) {}

  async updateLocation(
    req: Request,
    res: Response<ApiResponse<UpdateLocationResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const params = req.validated?.params as GetOneLocation | undefined;
      const rawLocationId = req.params.location_id;
      const locationId =
        params?.location_id ??
        (Array.isArray(rawLocationId) ? rawLocationId[0] : rawLocationId);

      if (!locationId) {
        throw new ApplicationError("Invalid location id.", {
          statusCode: 400,
          code: "INVALID_LOCATION_ID",
        });
      }

      const body = req.validated?.body as UpdateLocation | undefined;

      if (!body) {
        throw new ApplicationError("Invalid request body.", {
          statusCode: 400,
          code: "INVALID_BODY",
        });
      }

      const location = await this.updateLocationsService.updateLocation(
        userId,
        locationId,
        body,
      );

      res.status(200).json({
        success: true,
        message: "Location updated successfully.",
        data: location,
      });
    } catch (error) {
      next(error);
    }
  }
}
