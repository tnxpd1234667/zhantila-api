import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Response as ApiResponse } from "../../../shared/types/response";
import { UnauthorizedError } from "../../users/errors/user.errors";
import type { GetOneLocationRequest } from "../request-schemas/getLocationRequests.schema";
import type { DeleteLocationRequestsService } from "../services/deleteLocationRequests.service";

export class DeleteLocationRequestsController {
  constructor(
    private readonly deleteLocationRequestsService: DeleteLocationRequestsService,
  ) {}

  async deleteLocationRequest(
    req: Request,
    res: Response<ApiResponse<boolean>>,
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

      const deleted =
        await this.deleteLocationRequestsService.deleteLocationRequest(
          userId,
          locationRequestId,
        );

      res.status(200).json({
        success: true,
        message: "Location request deleted successfully.",
        data: deleted,
      });
    } catch (error) {
      next(error);
    }
  }
}
