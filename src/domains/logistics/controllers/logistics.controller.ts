import type { NextFunction, Request, Response } from "express";
import type { LogisticsService } from "../services/logistics.service";

export class LogisticsController {
  constructor(private readonly service: LogisticsService) {}

  getDeliverySettings = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getDeliveryPricingSettings();
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  updateDeliverySettings = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.upsertDeliveryPricingSettings(
        req.user?.userId ?? "",
        req.body,
      );
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  getReturnPolicy = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.getReturnPolicySettings();
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  updateReturnPolicy = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.upsertReturnPolicySettings(
        req.user?.userId ?? "",
        req.body,
      );
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  quoteDelivery = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.quoteDelivery(req.body);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  getFulfillment = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { orderId } = req.params as { orderId: string };
      const data = await this.service.getFulfillment(req.user?.userId ?? "", orderId);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  updateFulfillment = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { orderId } = req.params as { orderId: string };
      const data = await this.service.updateFulfillment(
        req.user?.userId ?? "",
        orderId,
        req.body,
      );
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  createReturn = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { orderId } = req.params as { orderId: string };
      const data = await this.service.createReturnRequest(
        req.user?.userId ?? "",
        orderId,
        req.body,
      );
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  listOrderReturns = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { orderId } = req.params as { orderId: string };
      const data = await this.service.listOrderReturns(req.user?.userId ?? "", orderId);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  resolveReturn = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { returnId } = req.params as { returnId: string };
      const data = await this.service.resolveReturnRequest(
        req.user?.userId ?? "",
        returnId,
        req.body,
      );
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };
}
