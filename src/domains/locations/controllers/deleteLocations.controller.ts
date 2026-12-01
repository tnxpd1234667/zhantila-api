import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../shared/types/response";
import { UnauthorizedError } from "../../users/errors/user.errors";
import type { GetOneLocation } from "../request-schemas/getLocations.schema";
import type { DeleteLocationResponse } from "../response-schemas/deleteLocations.schema";
import type { DeleteLocationsService } from "../services/deleteLocations.service";

export class DeleteLocationsController {
  constructor(
    private readonly deleteLocationsService: DeleteLocationsService,
  ) {}

  async deleteLocation(
    req: Request,
    res: Response<ApiResponse<DeleteLocationResponse>>,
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

      const deleted = await this.deleteLocationsService.deleteLocation(
        userId,
        locationId,
      );

      res.status(200).json({
        success: true,
        message: "Location deleted successfully.",
        data: { deleted },
      });
    } catch (error) {
      next(error);
    }
  }
}
