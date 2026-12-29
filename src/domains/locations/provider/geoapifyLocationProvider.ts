import {
  LocationProviderError,
  LocationProviderUnavailableError,
  type LocationProvider,
  type LookupLocationParams,
  type NormalizedLocation,
  type SearchLocationsParams,
} from "./locationProvider.types";

const GEOAPIFY_BASE_URL = "https://api.geoapify.com";
const DEFAULT_TIMEOUT_MS = 8_000;
const GEOAPIFY_ATTRIBUTION = "Powered by Geoapify | © OpenStreetMap contributors";

interface GeoapifyFeatureProperties {
  place_id?: unknown;
  name?: unknown;
  formatted?: unknown;
  address_line1?: unknown;
  city?: unknown;
  county?: unknown;
  state?: unknown;
  country?: unknown;
  country_code?: unknown;
  lat?: unknown;
  lon?: unknown;
  result_type?: unknown;
}

interface GeoapifyFeature {
  properties?: GeoapifyFeatureProperties;
  geometry?: { coordinates?: unknown };
}

interface GeoapifyResponse {
  features?: unknown;
}

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function normalizeGeoapifyFeature(feature: GeoapifyFeature): NormalizedLocation | null {
  const props = feature.properties;
  if (!props) return null;

  const coords = Array.isArray(feature.geometry?.coordinates)
    ? feature.geometry.coordinates
    : [];
  const lon = asNumber(props.lon) ?? asNumber(coords[0]);
  const lat = asNumber(props.lat) ?? asNumber(coords[1]);
  const placeId = asString(props.place_id);
  const formatted = asString(props.formatted) ?? asString(props.address_line1);

  if (!placeId || !formatted || lat === null || lon === null) {
    return null;
  }

  const displayName =
    asString(props.name) ?? asString(props.address_line1) ?? asString(props.city) ?? formatted;
  const rawCountryCode = asString(props.country_code);

  return {
    provider: "geoapify",
    provider_place_id: placeId,
    display_name: displayName,
    formatted_address: formatted,
    city: asString(props.city) ?? asString(props.county),
    state: asString(props.state),
    country: asString(props.country),
    country_code: rawCountryCode ? rawCountryCode.toUpperCase() : null,
    latitude: lat,
    longitude: lon,
    result_type: asString(props.result_type),
    attribution: GEOAPIFY_ATTRIBUTION,
  };
}

export class UnconfiguredLocationProvider implements LocationProvider {
  async search(_params: SearchLocationsParams): Promise<NormalizedLocation[]> {
    throw new LocationProviderUnavailableError(
      "Location search is unavailable because GEOAPIFY_API_KEY is not configured.",
    );
  }

  async lookup(_params: LookupLocationParams): Promise<NormalizedLocation | null> {
    throw new LocationProviderUnavailableError(
      "Location lookup is unavailable because GEOAPIFY_API_KEY is not configured.",
    );
  }
}

export interface GeoapifyProviderOptions {
  apiKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  baseUrl?: string;
}

export class GeoapifyLocationProvider implements LocationProvider {
  private readonly apiKey: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;
  private readonly baseUrl: string;

  constructor(options: GeoapifyProviderOptions) {
    this.apiKey = options.apiKey.trim();
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.baseUrl = (options.baseUrl ?? GEOAPIFY_BASE_URL).replace(/\/+$/, "");
  }

  private async fetchFeatures(url: URL, externalSignal?: AbortSignal): Promise<GeoapifyFeature[]> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error("Geoapify timeout")), this.timeoutMs);
    const onAbort = () => controller.abort(externalSignal?.reason);
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timer);
        throw new LocationProviderError("Location request was cancelled.");
      }
      externalSignal.addEventListener("abort", onAbort, { once: true });
    }

    try {
      const response = await this.fetchImpl(url.toString(), {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new LocationProviderError(
          `Location provider returned HTTP ${response.status}.`,
        );
      }

      const json = (await response.json()) as GeoapifyResponse;
      return Array.isArray(json.features) ? (json.features as GeoapifyFeature[]) : [];
    } catch (error) {
      if (error instanceof LocationProviderError) throw error;
      throw new LocationProviderError("Unable to reach location provider.", error);
    } finally {
      clearTimeout(timer);
      externalSignal?.removeEventListener("abort", onAbort);
    }
  }

  async search(params: SearchLocationsParams): Promise<NormalizedLocation[]> {
    const url = new URL(`${this.baseUrl}/v1/geocode/autocomplete`);
    url.searchParams.set("text", params.query.trim());
    url.searchParams.set("limit", String(params.limit));
    url.searchParams.set("apiKey", this.apiKey);
    if (params.countryCode) {
      url.searchParams.set("filter", `countrycode:${params.countryCode.toLowerCase()}`);
    }

    const features = await this.fetchFeatures(url, params.signal);
    const results: NormalizedLocation[] = [];
    for (const feature of features) {
      const normalized = normalizeGeoapifyFeature(feature);
      if (normalized) results.push(normalized);
    }
    return results;
  }

  async lookup(params: LookupLocationParams): Promise<NormalizedLocation | null> {
    let url: URL;
    if (params.placeId) {
      url = new URL(`${this.baseUrl}/v2/place-details`);
      url.searchParams.set("id", params.placeId.trim());
      url.searchParams.set("apiKey", this.apiKey);
    } else if (
      typeof params.latitude === "number" &&
      typeof params.longitude === "number"
    ) {
      url = new URL(`${this.baseUrl}/v1/geocode/reverse`);
      url.searchParams.set("lat", String(params.latitude));
      url.searchParams.set("lon", String(params.longitude));
      url.searchParams.set("limit", "1");
      url.searchParams.set("apiKey", this.apiKey);
    } else {
      throw new LocationProviderError("Lookup requires place_id or lat/lon coordinates.");
    }

    const features = await this.fetchFeatures(url, params.signal);
    for (const feature of features) {
      const normalized = normalizeGeoapifyFeature(feature);
      if (normalized) return normalized;
    }
    return null;
  }
}
