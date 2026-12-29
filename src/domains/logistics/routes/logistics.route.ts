import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { LogisticsController } from "../controllers/logistics.controller";
import {
  createReturnRequestSchema,
  deliveryPricingSettingsSchema,
  deliveryQuoteSchema,
  orderIdParamSchema,
  resolveReturnRequestSchema,
  returnIdParamSchema,
  returnPolicySettingsSchema,
  updateFulfillmentSchema,
} from "../schemas/logistics.schema";

export function createLogisticsRoutes(
  controller: LogisticsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  // Publicly readable active settings & quote endpoint
  router.get("/settings/delivery", controller.getDeliverySettings);
  router.get("/settings/return-policy", controller.getReturnPolicy);
  router.post(
    "/quote",
    validate({ body: deliveryQuoteSchema }),
    controller.quoteDelivery,
  );

  // Authenticated operations
  router.use(authenticate);

  router.put(
    "/settings/delivery",
    validate({ body: deliveryPricingSettingsSchema }),
    controller.updateDeliverySettings,
  );
  router.put(
    "/settings/return-policy",
    validate({ body: returnPolicySettingsSchema }),
    controller.updateReturnPolicy,
  );

  router.get(
    "/orders/:orderId/fulfillment",
    validate({ params: orderIdParamSchema }),
    controller.getFulfillment,
  );
  router.patch(
    "/orders/:orderId/fulfillment",
    validate({ params: orderIdParamSchema, body: updateFulfillmentSchema }),
    controller.updateFulfillment,
  );

  router.get(
    "/orders/:orderId/returns",
    validate({ params: orderIdParamSchema }),
    controller.listOrderReturns,
  );
  router.post(
    "/orders/:orderId/returns",
    validate({ params: orderIdParamSchema, body: createReturnRequestSchema }),
    controller.createReturn,
  );
  router.patch(
    "/returns/:returnId",
    validate({ params: returnIdParamSchema, body: resolveReturnRequestSchema }),
    controller.resolveReturn,
  );

  return router;
}
