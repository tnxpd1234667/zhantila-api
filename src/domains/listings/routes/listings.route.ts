import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import {
  handleUploadErrors,
  upload,
} from "../../../Infrastructure/file-upload";
import type { ListingsController } from "../controllers/listings.controller";
import { LISTING_IMAGES_MAX_FILES_PER_UPLOAD } from "../listing-images/types/listingImages.type";
import {
  createProductListingSchema,
  getAllListingsSchema,
  listingIdParamsSchema,
  listingImageParamsSchema,
  updateListingSchema,
} from "../request-schemas/listings.schema";

export function createListingsRoutes(
  listingsController: ListingsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  const optionalAuthenticate: RequestHandler = (req, res, next) => {
    const sessionId = req.cookies?.zhantila_session;
    if (!sessionId) {
      next();
      return;
    }
    void authenticate(req, res, next);
  };

  // Listings-owned discovery feed (CTO boundary: Listings owns HTTP response;
  // internal Recommendation service supplies ranked results).
  // Must be registered BEFORE `/:id` so "feed" is never parsed as a listing UUID.
  router.get("/feed", optionalAuthenticate, (req, res, next) => {
    void listingsController.getFeed(req, res, next);
  });

  router.get(
    "/",
    optionalAuthenticate,
    validate({ query: getAllListingsSchema }),
    (req, res, next) => {
      void listingsController.getAllListings(req, res, next);
    },
  );

  router.get(
    "/:id",
    optionalAuthenticate,
    validate({ params: listingIdParamsSchema }),
    (req, res, next) => {
      void listingsController.getOneListing(req, res, next);
    },
  );

  router.post(
    "/",
    authenticate,
    validate({ body: createProductListingSchema }),
    (req, res, next) => {
      void listingsController.createProductListing(req, res, next);
    },
  );

  router.patch(
    "/:id",
    authenticate,
    validate({ params: listingIdParamsSchema, body: updateListingSchema }),
    (req, res, next) => {
      void listingsController.updateListing(req, res, next);
    },
  );

  router.delete(
    "/:id",
    authenticate,
    validate({ params: listingIdParamsSchema }),
    (req, res, next) => {
      void listingsController.deleteListing(req, res, next);
    },
  );

  router.post(
    "/:id/images",
    authenticate,
    validate({ params: listingIdParamsSchema }),
    handleUploadErrors(upload.array("images", LISTING_IMAGES_MAX_FILES_PER_UPLOAD)),
    (req, res, next) => {
      void listingsController.uploadListingImages(req, res, next);
    },
  );

  router.delete(
    "/:id/images/:imageId",
    authenticate,
    validate({ params: listingImageParamsSchema }),
    (req, res, next) => {
      void listingsController.deleteListingImage(req, res, next);
    },
  );

  return router;
}
