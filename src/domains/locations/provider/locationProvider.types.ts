import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";

export type LocationProviderName = "geoapify";

export interface NormalizedLocation {
  provider: LocationProviderName;
  /** Stable opaque place identifier from the provider (proposed lookup identity). */
  provider_place_id: string;
  display_name: string;
  formatted_address: string;
  city: string | null;
  state: string | null;
  country: string | null;
  country_code: string | null;
  latitude: number;
  longitude: number;
  result_type: string | null;
  attribution: string;
}

export interface SearchLocationsParams {
  query: string;
  limit: number;
  countryCode?: string;
  signal?: AbortSignal;
}

export interface LookupLocationParams {
  placeId?: string;
  latitude?: number;
  longitude?: number;
  signal?: AbortSignal;
}

export interface LocationProvider {
  search(params: SearchLocationsParams): Promise<NormalizedLocation[]>;
  lookup(params: LookupLocationParams): Promise<NormalizedLocation | null>;
}

export class LocationProviderUnavailableError extends ApplicationError {
  constructor(message = "Location search provider is not configured.") {
    super(message, {
      statusCode: 503,
      code: "LOCATION_PROVIDER_UNAVAILABLE",
    });
  }
}

export class LocationProviderError extends ApplicationError {
  constructor(message = "Location search provider request failed.", cause?: unknown) {
    super(message, {
      statusCode: 502,
      code: "LOCATION_PROVIDER_ERROR",
      cause,
    });
  }
}

export class LocationProviderNotFoundError extends ApplicationError {
  constructor(message = "Location could not be resolved for the supplied identifier.") {
    super(message, {
      statusCode: 404,
      code: "LOCATION_NOT_FOUND",
    });
  }
}
