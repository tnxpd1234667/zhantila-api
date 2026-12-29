import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";

export interface RouteCoordinate {
  lat: number;
  lng: number;
}

export interface RoadRouteResult {
  distanceMeters: number;
  durationSeconds: number | null;
  provider: string;
  providerReference: string | null;
  calculationMethod: "road_routing";
  mode: "drive";
  quotedAt: string;
}

export interface RoadRoutingProvider {
  readonly providerName: string;
  calculateRoadRoute(
    origin: RouteCoordinate,
    destination: RouteCoordinate,
    options?: { timeoutMs?: number },
  ): Promise<RoadRouteResult>;
}

/**
 * Explicit fail-closed routing provider used when GEOAPIFY_API_KEY is not set.
 * Never silently falls back to Haversine straight-line distance.
 */
export class UnconfiguredRoutingProvider implements RoadRoutingProvider {
  readonly providerName = "unconfigured";

  async calculateRoadRoute(
    _origin: RouteCoordinate,
    _destination: RouteCoordinate,
    _options?: { timeoutMs?: number },
  ): Promise<RoadRouteResult> {
    throw new ApplicationError(
      "Road-distance routing provider is not configured. Set GEOAPIFY_API_KEY to enable delivery quotes.",
      { statusCode: 503, code: "ROUTING_PROVIDER_UNCONFIGURED" },
    );
  }
}

export interface GeoapifyRoutingProviderOptions {
  apiKey: string;
  baseUrl?: string;
  defaultTimeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Geoapify Routing API adapter (https://apidocs.geoapify.com/docs/routing/).
 *
 * Verified contract:
 * - Endpoint: GET /v1/routing?waypoints=lat1,lon1|lat2,lon2&mode=drive&apiKey=...
 * - Coordinate order: latitude,longitude (pipe-separated).
 * - Response: GeoJSON FeatureCollection where features[0].properties.distance
 *   is road distance in integer/float meters and properties.time is seconds.
 */
export class GeoapifyRoutingProvider implements RoadRoutingProvider {
  readonly providerName = "geoapify";
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly defaultTimeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: GeoapifyRoutingProviderOptions) {
    this.apiKey = options.apiKey;
    this.baseUrl = (options.baseUrl ?? "https://api.geoapify.com").replace(/\/+$/, "");
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? 5000;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async calculateRoadRoute(
    origin: RouteCoordinate,
    destination: RouteCoordinate,
    options?: { timeoutMs?: number },
  ): Promise<RoadRouteResult> {
    if (
      !Number.isFinite(origin.lat) ||
      !Number.isFinite(origin.lng) ||
      !Number.isFinite(destination.lat) ||
      !Number.isFinite(destination.lng)
    ) {
      throw new ApplicationError("Valid origin and destination coordinates are required.", {
        statusCode: 400,
        code: "INVALID_ROUTE_COORDINATES",
      });
    }

    const waypoints = `${origin.lat},${origin.lng}|${destination.lat},${destination.lng}`;
    const url = `${this.baseUrl}/v1/routing?waypoints=${encodeURIComponent(
      waypoints,
    )}&mode=drive&apiKey=${encodeURIComponent(this.apiKey)}`;

    const controller = new AbortController();
    const timeoutMs = options?.timeoutMs ?? this.defaultTimeoutMs;
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await this.fetchImpl(url, {
        method: "GET",
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });

      if (!response.ok) {
        throw new ApplicationError(
          `Road routing provider returned HTTP ${response.status}.`,
          { statusCode: 502, code: "ROUTING_PROVIDER_ERROR" },
        );
      }

      const payload = (await response.json()) as {
        features?: Array<{
          properties?: {
            distance?: unknown;
            time?: unknown;
          };
        }>;
      };

      const feature = payload?.features?.[0];
      const rawDistance = feature?.properties?.distance;
      if (!feature || typeof rawDistance !== "number" || !Number.isFinite(rawDistance) || rawDistance < 0) {
        throw new ApplicationError(
          "No valid road route could be found between the selected coordinates.",
          { statusCode: 422, code: "ROUTE_NOT_FOUND" },
        );
      }

      const rawTime = feature.properties?.time;
      const durationSeconds =
        typeof rawTime === "number" && Number.isFinite(rawTime) && rawTime >= 0
          ? Math.round(rawTime)
          : null;

      return {
        distanceMeters: Math.round(rawDistance),
        durationSeconds,
        provider: this.providerName,
        providerReference: response.headers.get("x-request-id"),
        calculationMethod: "road_routing",
        mode: "drive",
        quotedAt: new Date().toISOString(),
      };
    } catch (error) {
      if (error instanceof ApplicationError) throw error;
      if (error instanceof Error && error.name === "AbortError") {
        throw new ApplicationError("Road routing request timed out.", {
          statusCode: 504,
          code: "ROUTING_PROVIDER_TIMEOUT",
        });
      }
      throw new ApplicationError("Road routing service is currently unavailable.", {
        statusCode: 503,
        code: "ROUTING_PROVIDER_UNAVAILABLE",
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
