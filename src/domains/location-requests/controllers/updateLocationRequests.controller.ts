import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../shared/types/response";
import { UnauthorizedError } from "../../users/errors/user.errors";
import type {
  GetOneLocationRequest,
} from "../request-schemas/getLocationRequests.schema";
import type { UpdateLocationRequest } from "../request-schemas/updateLocationRequests.schema";
import type { UpdateLocationRequestResponse } from "../response-schemas/updateLocationRequests.schema";
import type { UpdateLocationRequestsService } from "../services/updateLocationRequests.service";

export class UpdateLocationRequestsController {
  constructor(
    private readonly updateLocationRequestsService: UpdateLocationRequestsService,
  ) {}

  async updateLocationRequest(
    req: Request,
    res: Response<ApiResponse<UpdateLocationRequestResponse>>,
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

      const body = req.validated?.body as UpdateLocationRequest | undefined;

      if (!body) {
        throw new ApplicationError("Invalid request body.", {
          statusCode: 400,
          code: "INVALID_BODY",
        });
      }

      const updatedRequest =
        await this.updateLocationRequestsService.updateLocationRequest(
          userId,
          locationRequestId,
          body,
        );

      res.status(200).json({
        success: true,
        message: "Location request updated successfully.",
        data: updatedRequest,
      });
    } catch (error) {
      next(error);
    }
  }
}
