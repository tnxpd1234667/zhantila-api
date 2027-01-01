import type { NextFunction, Request, Response } from "express";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import { removeTemporaryFiles } from "../../../Infrastructure/file-upload";
import { UnauthorizedError } from "../../users/errors/user.errors";
import type {
  CreateProductListingInput,
  GetAllListingsQuery,
  UpdateListingInput,
} from "../request-schemas/listings.schema";
import type { ListingsService } from "../services/listings.service";
import { getRecommendationsQuerySchema } from "../../recommendations/request-schemas/recommendations.schema";

export interface ListingFeedProvider {
  getRecommendations(
    query: {
      page: number;
      limit: number;
      listing_type?: "product" | "service" | "skill";
      category_id?: string;
    },
    userId?: string,
  ): Promise<{ data: unknown[]; meta: unknown }>;
}

export class ListingsController {
  constructor(
    private readonly listingsService: ListingsService,
    private readonly feedProvider?: ListingFeedProvider,
  ) {}

  async getFeed(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      if (!this.feedProvider) {
        throw new ApplicationError("Discovery feed service is not configured.", {
          statusCode: 503,
          code: "FEED_SERVICE_UNAVAILABLE",
        });
      }
      const parsed = getRecommendationsQuerySchema.safeParse(req.query);
      if (!parsed.success) {
        throw new ApplicationError("Invalid feed query parameters.", {
          statusCode: 400,
          code: "INVALID_QUERY",
        });
      }
      const actorUserId = req.user?.userId ?? req.user?.id;
      const result = await this.feedProvider.getRecommendations(
        parsed.data,
        actorUserId,
      );
      res.status(200).json({
        success: true,
        message: "Listings feed retrieved successfully.",
        data: result.data,
        meta: result.meta,
      });
    } catch (error) {
      next(error);
    }
  }

  async getAllListings(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const query = req.validated?.query as GetAllListingsQuery | undefined;
      if (!query) {
        throw new ApplicationError("Invalid request query.", {
          statusCode: 400,
          code: "INVALID_QUERY",
        });
      }
      const actorUserId = req.user?.userId ?? req.user?.id;
      const result = await this.listingsService.getAllListings(query, actorUserId);

      res.status(200).json({
        success: true,
        message: "Listings retrieved successfully.",
        data: result.data,
        meta: result.meta,
      });
    } catch (error) {
      next(error);
    }
  }

  async getOneListing(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const params = req.validated?.params as { id: string } | undefined;
      const id = params?.id ?? (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id);
      if (!id) {
        throw new ApplicationError("Invalid listing id.", {
          statusCode: 400,
          code: "INVALID_LISTING_ID",
        });
      }
      const actorUserId = req.user?.userId ?? req.user?.id;
      const listing = await this.listingsService.getOneListing(id, actorUserId);

      res.status(200).json({
        success: true,
        message: "Listing retrieved successfully.",
        data: listing,
      });
    } catch (error) {
      next(error);
    }
  }

  async createProductListing(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const actorUserId = req.user?.userId ?? req.user?.id;
      if (!actorUserId) throw new UnauthorizedError();

      const body = req.validated?.body as CreateProductListingInput | undefined;
      if (!body) {
        throw new ApplicationError("Invalid request body.", {
          statusCode: 400,
          code: "INVALID_BODY",
        });
      }

      const listing = await this.listingsService.createProductListing(actorUserId, body);
      res.status(201).json({
        success: true,
        message: "Listing created successfully.",
        data: listing,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateListing(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const actorUserId = req.user?.userId ?? req.user?.id;
      if (!actorUserId) throw new UnauthorizedError();

      const params = req.validated?.params as { id: string } | undefined;
      const body = req.validated?.body as UpdateListingInput | undefined;
      if (!params?.id || !body) {
        throw new ApplicationError("Invalid request payload.", {
          statusCode: 400,
          code: "INVALID_PAYLOAD",
        });
      }

      const listing = await this.listingsService.updateListing(actorUserId, params.id, body);
      res.status(200).json({
        success: true,
        message: "Listing updated successfully.",
        data: listing,
      });
    } catch (error) {
      next(error);
    }
  }

  async deleteListing(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const actorUserId = req.user?.userId ?? req.user?.id;
      if (!actorUserId) throw new UnauthorizedError();

      const params = req.validated?.params as { id: string } | undefined;
      if (!params?.id) {
        throw new ApplicationError("Invalid listing id.", {
          statusCode: 400,
          code: "INVALID_LISTING_ID",
        });
      }

      const result = await this.listingsService.deleteListing(actorUserId, params.id);
      res.status(200).json({
        success: true,
        message: "Listing deleted successfully.",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  async uploadListingImages(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    const files = Array.isArray(req.files) ? req.files : [];
    try {
      const actorUserId = req.user?.userId ?? req.user?.id;
      if (!actorUserId) throw new UnauthorizedError();

      const params = req.validated?.params as { id: string } | undefined;
      if (!params?.id) {
        throw new ApplicationError("Invalid listing id.", {
          statusCode: 400,
          code: "INVALID_LISTING_ID",
        });
      }

      const rawDisplayOrder = req.body?.display_order;
      const displayOrder =
        rawDisplayOrder !== undefined && rawDisplayOrder !== ""
          ? Number(rawDisplayOrder)
          : undefined;

      const uploaded = await this.listingsService.uploadListingImages(
        actorUserId,
        params.id,
        files,
        Number.isFinite(displayOrder) ? displayOrder : undefined,
      );

      res.status(201).json({
        success: true,
        message: "Listing images uploaded successfully.",
        data: uploaded,
      });
    } catch (error) {
      await removeTemporaryFiles(files);
      next(error);
    }
  }

  async deleteListingImage(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const actorUserId = req.user?.userId ?? req.user?.id;
      if (!actorUserId) throw new UnauthorizedError();

      const params = req.validated?.params as
        | { id: string; imageId: string }
        | undefined;
      if (!params?.id || !params?.imageId) {
        throw new ApplicationError("Invalid image parameters.", {
          statusCode: 400,
          code: "INVALID_PARAMS",
        });
      }

      const result = await this.listingsService.deleteListingImage(
        actorUserId,
        params.id,
        params.imageId,
      );

      res.status(200).json({
        success: true,
        message: "Listing image deleted successfully.",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}
