import type { NextFunction, Request, Response } from "express";
import type { ResellerService } from "../services/reseller.service";

export class ResellerController {
  constructor(private readonly service: ResellerService) {}

  updateListingCommission = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { listingId } = req.params as { listingId: string };
      const data = await this.service.updateListingCommission(
        req.user?.userId ?? "",
        listingId,
        req.body,
      );
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  createReferralLink = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { listing_id } = req.body as { listing_id: string };
      const data = await this.service.createOrGetReferralLink(
        req.user?.userId ?? "",
        listing_id,
      );
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  recordAttribution = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { code } = req.body as { code: string };
      const data = await this.service.recordAttribution(req.user?.userId ?? "", code);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  listMyLinks = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.listMyReferralLinks(req.user?.userId ?? "");
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  listMyEarnings = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.listMyEarnings(req.user?.userId ?? "");
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

  listShopCommissions = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { shopId } = req.params as { shopId: string };
      const data = await this.service.listShopCommissions(req.user?.userId ?? "", shopId);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };
}
