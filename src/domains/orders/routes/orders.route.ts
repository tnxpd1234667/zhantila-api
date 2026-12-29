import { Router, type RequestHandler } from "express";
import { validate } from "../../../cross-cutting/Validator/validator";
import type { OrdersController } from "../controllers/orders.controller";
import {
  cancelOrderSchema,
  createOrderSchema,
  initiatePaymentSchema,
  listOrdersQuerySchema,
  orderIdParamsSchema,
  sellerOrdersParamsSchema,
  updateOrderStatusSchema,
  verifyPaymentParamsSchema,
} from "../request-schemas/orders.schema";

export function createOrdersRoutes(
  controller: OrdersController,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.use(authenticate);

  router.post(
    "/",
    validate({ body: createOrderSchema }),
    (req, res, next) => {
      void controller.createOrder(req, res, next);
    },
  );

  router.get(
    "/me",
    validate({ query: listOrdersQuerySchema }),
    (req, res, next) => {
      void controller.listBuyerOrders(req, res, next);
    },
  );

  router.get(
    "/shop/:shopId",
    validate({ params: sellerOrdersParamsSchema, query: listOrdersQuerySchema }),
    (req, res, next) => {
      void controller.listSellerOrders(req, res, next);
    },
  );

  router.get(
    "/:id",
    validate({ params: orderIdParamsSchema }),
    (req, res, next) => {
      void controller.getOrder(req, res, next);
    },
  );

  router.patch(
    "/:id/status",
    validate({ params: orderIdParamsSchema, body: updateOrderStatusSchema }),
    (req, res, next) => {
      void controller.updateStatus(req, res, next);
    },
  );

  router.post(
    "/:id/cancel",
    validate({ params: orderIdParamsSchema, body: cancelOrderSchema }),
    (req, res, next) => {
      void controller.cancelOrder(req, res, next);
    },
  );

  router.post(
    "/:id/payments/initiate",
    validate({ params: orderIdParamsSchema, body: initiatePaymentSchema }),
    (req, res, next) => {
      void controller.initiatePayment(req, res, next);
    },
  );

  router.post(
    "/:id/payments/:txRef/verify",
    validate({ params: verifyPaymentParamsSchema }),
    (req, res, next) => {
      void controller.verifyPayment(req, res, next);
    },
  );

  return router;
}
