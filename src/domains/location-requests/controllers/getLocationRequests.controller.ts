import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../shared/types/response";
import { UnauthorizedError } from "../../users/errors/user.errors";
import type {
  GetAllLocationRequests,
  GetOneLocationRequest,
} from "../request-schemas/getLocationRequests.schema";
import type {
  GetAllLocationRequestsResponse,
  GetOneLocationRequestResponse,
} from "../response-schemas/getLocationRequests.schema";
import type { GetLocationRequestsService } from "../services/getLocationRequests.service";
import type { GetAllLocationRequestsParams } from "../types/getLocationRequests.type";

export class GetLocationRequestsController {
  constructor(
    private readonly getLocationRequestsService: GetLocationRequestsService,
  ) {}

  async getAllLocationRequests(
    req: Request,
    res: Response<ApiResponse<GetAllLocationRequestsResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const query = req.validated?.query as
        | GetAllLocationRequests
        | undefined;

      if (!query) {
        throw new ApplicationError("Invalid request query.", {
          statusCode: 400,
          code: "INVALID_QUERY",
        });
      }

      const params: GetAllLocationRequestsParams = {
        limit: query.limit,
        page: query.page,
        order: query.order,
        ...(query.search !== undefined ? { search: query.search } : {}),
        ...(query.requested_type !== undefined
          ? { requested_type: query.requested_type }
          : {}),
        ...(query.parent_location_id !== undefined
          ? { parent_location_id: query.parent_location_id }
          : {}),
        ...(query.requested_by_user_id !== undefined
          ? { requested_by_user_id: query.requested_by_user_id }
          : {}),
        ...(query.status !== undefined ? { status: query.status } : {}),
        ...(query.country_code !== undefined
          ? { country_code: query.country_code }
          : {}),
      };

      const result =
        await this.getLocationRequestsService.getAllLocationRequests(
          userId,
          params,
        );

      res.status(200).json({
        success: true,
        message: "Location requests retrieved successfully.",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async getOneLocationRequest(
    req: Request,
    res: Response<ApiResponse<GetOneLocationRequestResponse>>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = req.user?.userId ?? req.user?.id;

      if (!userId) {
        throw new UnauthorizedError();
      }

      const params = req.validated?.params as
        | GetOneLocationRequest
        | undefined;
      const rawLocationRequestId = req.params.location_request_id;
      const locationRequestId =
        params?.location_request_id ??
        (Array.isArray(rawLocationRequestId)
          ? rawLocationRequestId[0]
          : rawLocationRequestId);

      if (!locationRequestId) {
        throw new ApplicationError("Invalid location request id.", {
          statusCode: 400,
          code: "INVALID_LOCATION_REQUEST_ID",
        });
      }

      const result =
        await this.getLocationRequestsService.getOneLocationRequest(
          userId,
          locationRequestId,
        );

      res.status(200).json({
        success: true,
        message: "Location request retrieved successfully.",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}
