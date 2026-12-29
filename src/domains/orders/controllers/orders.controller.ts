import type { NextFunction, Request, Response } from "express";
import { UnauthorizedError } from "../../users/errors/user.errors";
import type {
  CancelOrderInput,
  CreateOrderInput,
  InitiatePaymentInputDto,
  ListOrdersQuery,
  UpdateOrderStatusInput,
} from "../request-schemas/orders.schema";
import type { OrdersService } from "../services/orders.service";

export class OrdersController {
  constructor(private readonly service: OrdersService) {}

  private actorId(req: Request): string {
    const id = req.user?.userId ?? req.user?.id;
    if (!id) throw new UnauthorizedError();
    return id;
  }

  async createOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const body = (req.validated?.body ?? req.body) as CreateOrderInput;
      const order = await this.service.createOrder(this.actorId(req), body);
      res.status(201).json({
        success: true,
        message: "Order created successfully.",
        data: order,
      });
    } catch (error) {
      next(error);
    }
  }

  async getOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const params = (req.validated?.params ?? req.params) as { id: string };
      const order = await this.service.getOrderById(this.actorId(req), params.id);
      res.status(200).json({
        success: true,
        message: "Order retrieved successfully.",
        data: order,
      });
    } catch (error) {
      next(error);
    }
  }

  async listBuyerOrders(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = (req.validated?.query ?? req.query) as ListOrdersQuery;
      const result = await this.service.listBuyerOrders(this.actorId(req), query);
      res.status(200).json({
        success: true,
        message: "Buyer orders retrieved successfully.",
        data: result.data,
        meta: result.meta,
      });
    } catch (error) {
      next(error);
    }
  }

  async listSellerOrders(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const params = (req.validated?.params ?? req.params) as { shopId: string };
      const query = (req.validated?.query ?? req.query) as ListOrdersQuery;
      const result = await this.service.listSellerOrders(
        this.actorId(req),
        params.shopId,
        query,
      );
      res.status(200).json({
        success: true,
        message: "Seller orders retrieved successfully.",
        data: result.data,
        meta: result.meta,
      });
    } catch (error) {
      next(error);
    }
  }

  async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const params = (req.validated?.params ?? req.params) as { id: string };
      const body = (req.validated?.body ?? req.body) as UpdateOrderStatusInput;
      const order = await this.service.updateOrderStatus(
        this.actorId(req),
        params.id,
        body,
      );
      res.status(200).json({
        success: true,
        message: "Order status updated successfully.",
        data: order,
      });
    } catch (error) {
      next(error);
    }
  }

  async cancelOrder(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const params = (req.validated?.params ?? req.params) as { id: string };
      const body = (req.validated?.body ?? req.body) as CancelOrderInput | undefined;
      const order = await this.service.cancelOrder(
        this.actorId(req),
        params.id,
        body?.reason,
      );
      res.status(200).json({
        success: true,
        message: "Order cancelled successfully.",
        data: order,
      });
    } catch (error) {
      next(error);
    }
  }

  async initiatePayment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const params = (req.validated?.params ?? req.params) as { id: string };
      const body = (req.validated?.body ?? req.body) as InitiatePaymentInputDto | undefined;
      const order = await this.service.initiatePayment(
        this.actorId(req),
        params.id,
        body?.return_url,
      );
      res.status(200).json({
        success: true,
        message: "Payment initiated successfully.",
        data: order,
      });
    } catch (error) {
      next(error);
    }
  }

  async verifyPayment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const params = (req.validated?.params ?? req.params) as {
        id: string;
        txRef: string;
      };
      const order = await this.service.verifyPayment(
        this.actorId(req),
        params.id,
        params.txRef,
      );
      res.status(200).json({
        success: true,
        message: "Payment verification completed.",
        data: order,
      });
    } catch (error) {
      next(error);
    }
  }
}
