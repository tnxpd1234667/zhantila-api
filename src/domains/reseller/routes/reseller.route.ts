import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { ResellerController } from "../controllers/reseller.controller";
import {
  createReferralLinkSchema,
  listingIdParamSchema,
  recordAttributionSchema,
  shopIdParamSchema,
  updateListingCommissionSchema,
} from "../schemas/reseller.schema";

export function createResellerRoutes(
  controller: ResellerController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  router.patch(
    "/listings/:listingId/commission",
    validate({ params: listingIdParamSchema, body: updateListingCommissionSchema }),
    controller.updateListingCommission,
  );

  router.post(
    "/links",
    validate({ body: createReferralLinkSchema }),
    controller.createReferralLink,
  );
  router.get("/links/me", controller.listMyLinks);

  router.post(
    "/attributions",
    validate({ body: recordAttributionSchema }),
    controller.recordAttribution,
  );

  router.get("/earnings/me", controller.listMyEarnings);

  router.get(
    "/shops/:shopId/commissions",
    validate({ params: shopIdParamSchema }),
    controller.listShopCommissions,
  );

  return router;
}
