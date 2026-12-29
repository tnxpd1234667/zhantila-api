import type { NextFunction, Request, Response } from "express";
import type { GetRecommendationsQuery } from "../request-schemas/recommendations.schema";
import type { RecommendationsService } from "../services/recommendations.service";

export class RecommendationsController {
  constructor(private readonly service: RecommendationsService) {}

  async getStatus(
    _req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const status = await this.service.getStatus();
      res.status(200).json({
        success: true,
        message: "Recommendation status retrieved successfully.",
        data: status,
      });
    } catch (error) {
      next(error);
    }
  }

  async getRecommendations(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const query = (req.validated?.query ?? req.query) as GetRecommendationsQuery;
      const actorUserId = req.user?.userId ?? req.user?.id;
      const result = await this.service.getRecommendations({
        ...(actorUserId ? { userId: actorUserId } : {}),
        page: query.page,
        limit: query.limit,
        ...(query.listing_type ? { listingType: query.listing_type } : {}),
        ...(query.category_id ? { categoryId: query.category_id } : {}),
      });
      res.status(200).json({
        success: true,
        message: "Recommendations retrieved successfully.",
        data: result.data,
        meta: result.meta,
      });
    } catch (error) {
      next(error);
    }
  }
}
