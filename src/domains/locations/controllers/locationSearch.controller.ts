import type { NextFunction, Request, Response } from "express";
import {
  LocationProviderNotFoundError,
  type LocationProvider,
} from "../provider/locationProvider.types";
import type {
  LookupLocationQuery,
  SearchLocationsQuery,
} from "../request-schemas/locationProvider.schema";

export class LocationSearchController {
  constructor(private readonly provider: LocationProvider) {}

  async search(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = (req.validated?.query ?? req.query) as SearchLocationsQuery;
      const results = await this.provider.search({
        query: query.q,
        limit: query.limit,
        ...(query.country_code ? { countryCode: query.country_code } : {}),
      });
      res.status(200).json({
        success: true,
        message: "Location suggestions retrieved successfully.",
        data: results,
      });
    } catch (error) {
      next(error);
    }
  }

  async lookup(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = (req.validated?.query ?? req.query) as LookupLocationQuery;
      const result = await this.provider.lookup({
        ...(query.place_id ? { placeId: query.place_id } : {}),
        ...(query.lat !== undefined ? { latitude: query.lat } : {}),
        ...(query.lon !== undefined ? { longitude: query.lon } : {}),
      });
      if (!result) {
        throw new LocationProviderNotFoundError();
      }
      res.status(200).json({
        success: true,
        message: "Location resolved successfully.",
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }
}
