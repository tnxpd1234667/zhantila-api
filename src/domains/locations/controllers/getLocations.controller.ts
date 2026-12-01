import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../shared/types/response";
import type { PaginationResponse } from "../../../shared/types/pagination";
import type {
  GetAllLocations as GetAllLocationsRequest,
  GetOneLocation as GetOneLocationRequest,
} from "../request-schemas/getLocations.schema";
import type {
  GetHierarchicalLocationSchema,
  GetLocationSchema,
} from "../response-schemas/getLocations.schema";
import type { GetLocationsService } from "../services/getLocations.service";
import type { GetAllLocationsParams } from "../types/getLocations.type";

export class GetLocationsController {
  constructor(private readonly getLocationsService: GetLocationsService) {}

  async getAllLocations(
    req: Request,
    res: Response<
      ApiResponse<PaginationResponse<GetHierarchicalLocationSchema>>
    >,
    next: NextFunction,
  ): Promise<void> {
    try {
      const query = req.validated?.query as
        | GetAllLocationsRequest
        | undefined;

      if (!query) {
        throw new ApplicationError("Invalid request query.", {
          statusCode: 400,
          code: "INVALID_QUERY",
        });
      }

      const params: GetAllLocationsParams = {
        limit: query.limit,
        page: query.page,
        order: query.order,
        ...(query.search !== undefined ? { search: query.search } : {}),
        ...(query.type !== undefined ? { type: query.type } : {}),
        ...(query.parent_location_id !== undefined
          ? { parentLocationId: query.parent_location_id }
          : {}),
        ...(query.country_code !== undefined
          ? { countryCode: query.country_code }
          : {}),
      };

      const result = await this.getLocationsService.getAllLocations(params);

      res.status(200).json({
        success: true,
        message: "Locations retrieved successfully.",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getOneLocation(
    req: Request,
    res: Response<ApiResponse<GetLocationSchema>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const params = req.validated?.params as
        | GetOneLocationRequest
        | undefined;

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

      const location = await this.getLocationsService.getOneLocation(
        locationId,
      );

      res.status(200).json({
        success: true,
        message: "Location retrieved successfully.",
        data: location as GetLocationSchema,
      });
    } catch (error) {
      next(error);
    }
  }
}
