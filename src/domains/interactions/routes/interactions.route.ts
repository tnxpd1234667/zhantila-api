import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { validate } from "../../../cross-cutting/Validator/validator";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import { ListingLikes } from "../../../Infrastructure/postgres-sequelize/models/ListingLikes";
import { ListingReviews } from "../../../Infrastructure/postgres-sequelize/models/ListingReviews";
import { Listings } from "../../../Infrastructure/postgres-sequelize/models/Listings";
import { ListingViews } from "../../../Infrastructure/postgres-sequelize/models/ListingViews";
import { ListingWishlists } from "../../../Infrastructure/postgres-sequelize/models/ListingWishlists";
import { UnauthorizedError } from "../../users/errors/user.errors";

const listingIdParamsSchema = z.object({
  listingId: z.uuid(),
});

const ratingBodySchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).nullable().optional(),
});

async function assertListingExists(listingId: string): Promise<void> {
  const listing = await Listings.findByPk(listingId, { attributes: ["id", "deletedAt"] });
  if (!listing || listing.deletedAt) {
    throw new ApplicationError("Listing not found.", {
      statusCode: 404,
      code: "LISTING_NOT_FOUND",
    });
  }
}

/**
 * Local interaction routes for M3.
 *
 * CTO decision: binary likes (`listing_likes`) and explicit numeric ratings
 * (`listing_reviews`) remain strictly separate interaction types. A like is
 * NEVER converted to a 5-star rating.
 */
export function createInteractionsRoutes(authenticate: RequestHandler): Router {
  const router = Router();

  // Public summary counts (no PII)
  router.get(
    "/:listingId/summary",
    validate({ params: listingIdParamsSchema }),
    async (req, res, next) => {
      try {
        const { listingId } = req.params as { listingId: string };
        await assertListingExists(listingId);
        const [likesCount, wishlistCount, viewsCount, reviews] = await Promise.all([
          ListingLikes.count({ where: { listingId } }),
          ListingWishlists.count({ where: { listingId } }),
          ListingViews.count({ where: { listingId } }),
          ListingReviews.findAll({ where: { listingId }, attributes: ["rating"] }),
        ]);
        const ratingsCount = reviews.length;
        const averageRating =
          ratingsCount > 0
            ? Number((reviews.reduce((s, r) => s + r.rating, 0) / ratingsCount).toFixed(2))
            : null;
        res.status(200).json({
          success: true,
          data: {
            listing_id: listingId,
            likes_count: likesCount,
            wishlist_count: wishlistCount,
            views_count: viewsCount,
            ratings_count: ratingsCount,
            average_rating: averageRating,
          },
        });
      } catch (error) {
        next(error);
      }
    },
  );

  // Public/optional-auth view recording
  router.post(
    "/:listingId/view",
    validate({ params: listingIdParamsSchema }),
    async (req, res, next) => {
      try {
        const { listingId } = req.params as { listingId: string };
        await assertListingExists(listingId);
        const created = await ListingViews.create({
          listingId,
          userId: req.user?.userId ?? null,
          viewedAt: new Date(),
        });
        res.status(201).json({
          success: true,
          data: { view_id: created.viewId, listing_id: listingId, viewed_at: created.viewedAt },
        });
      } catch (error) {
        next(error);
      }
    },
  );

  // Authenticated interactions
  router.use(authenticate);

  // Binary LIKE (idempotent create / delete)
  router.post(
    "/:listingId/like",
    validate({ params: listingIdParamsSchema }),
    async (req, res, next) => {
      try {
        const userId = req.user?.userId;
        if (!userId) throw new UnauthorizedError();
        const { listingId } = req.params as { listingId: string };
        await assertListingExists(listingId);
        const [row, created] = await ListingLikes.findOrCreate({
          where: { userId, listingId },
          defaults: { userId, listingId, likedAt: new Date() },
        });
        res.status(created ? 201 : 200).json({
          success: true,
          data: {
            id: row.id,
            listing_id: listingId,
            interaction_type: "like" as const,
            liked: true,
            liked_at: row.likedAt,
          },
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.delete(
    "/:listingId/like",
    validate({ params: listingIdParamsSchema }),
    async (req, res, next) => {
      try {
        const userId = req.user?.userId;
        if (!userId) throw new UnauthorizedError();
        const { listingId } = req.params as { listingId: string };
        await ListingLikes.destroy({ where: { userId, listingId } });
        res.status(200).json({
          success: true,
          data: { listing_id: listingId, interaction_type: "like" as const, liked: false },
        });
      } catch (error) {
        next(error);
      }
    },
  );

  // Explicit NUMERIC RATING (1–5, separate from binary like)
  router.put(
    "/:listingId/rating",
    validate({ params: listingIdParamsSchema, body: ratingBodySchema }),
    async (req, res, next) => {
      try {
        const userId = req.user?.userId;
        if (!userId) throw new UnauthorizedError();
        const { listingId } = req.params as { listingId: string };
        const { rating, comment } = req.body as { rating: number; comment?: string | null };
        await assertListingExists(listingId);

        const existing = await ListingReviews.findOne({ where: { userId, listingId } });
        if (existing) {
          await existing.update({
            rating,
            comment: comment !== undefined ? comment : existing.comment,
            reviewedAt: new Date(),
          });
          res.status(200).json({
            success: true,
            data: {
              id: existing.id,
              listing_id: listingId,
              interaction_type: "rating" as const,
              rating: existing.rating,
              comment: existing.comment,
              reviewed_at: existing.reviewedAt,
            },
          });
          return;
        }

        const created = await ListingReviews.create({
          userId,
          listingId,
          rating,
          comment: comment ?? null,
          reviewedAt: new Date(),
        });
        res.status(201).json({
          success: true,
          data: {
            id: created.id,
            listing_id: listingId,
            interaction_type: "rating" as const,
            rating: created.rating,
            comment: created.comment,
            reviewed_at: created.reviewedAt,
          },
        });
      } catch (error) {
        next(error);
      }
    },
  );

  // WISHLIST (idempotent create / delete)
  router.post(
    "/:listingId/wishlist",
    validate({ params: listingIdParamsSchema }),
    async (req, res, next) => {
      try {
        const userId = req.user?.userId;
        if (!userId) throw new UnauthorizedError();
        const { listingId } = req.params as { listingId: string };
        await assertListingExists(listingId);
        const [row, created] = await ListingWishlists.findOrCreate({
          where: { userId, listingId },
          defaults: { userId, listingId, addedAt: new Date() },
        });
        res.status(created ? 201 : 200).json({
          success: true,
          data: {
            id: row.id,
            listing_id: listingId,
            interaction_type: "wishlist" as const,
            wishlisted: true,
            added_at: row.addedAt,
          },
        });
      } catch (error) {
        next(error);
      }
    },
  );

  router.delete(
    "/:listingId/wishlist",
    validate({ params: listingIdParamsSchema }),
    async (req, res, next) => {
      try {
        const userId = req.user?.userId;
        if (!userId) throw new UnauthorizedError();
        const { listingId } = req.params as { listingId: string };
        await ListingWishlists.destroy({ where: { userId, listingId } });
        res.status(200).json({
          success: true,
          data: { listing_id: listingId, interaction_type: "wishlist" as const, wishlisted: false },
        });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
