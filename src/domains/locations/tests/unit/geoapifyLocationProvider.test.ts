import { describe, expect, it, jest } from "@jest/globals";
import {
  GeoapifyLocationProvider,
  UnconfiguredLocationProvider,
} from "../../provider/geoapifyLocationProvider";
import {
  LocationProviderError,
  LocationProviderUnavailableError,
} from "../../provider/locationProvider.types";

const sampleFeature = {
  properties: {
    place_id: "51abc123",
    name: "Bole",
    formatted: "Bole, Addis Ababa, Ethiopia",
    city: "Addis Ababa",
    state: "Addis Ababa",
    country: "Ethiopia",
    country_code: "et",
    lat: 8.9978,
    lon: 38.7868,
    result_type: "suburb",
  },
};

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("GeoapifyLocationProvider", () => {
  it("normalizes search suggestions and passes country filter and limit", async () => {
    const fetchImpl = jest
      .fn<typeof fetch>()
      .mockResolvedValue(makeJsonResponse({ features: [sampleFeature] }));
    const provider = new GeoapifyLocationProvider({ apiKey: "test-key", fetchImpl });

    const results = await provider.search({
      query: "Bole",
      limit: 5,
      countryCode: "ET",
    });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      provider: "geoapify",
      provider_place_id: "51abc123",
      display_name: "Bole",
      city: "Addis Ababa",
      country_code: "ET",
      latitude: 8.9978,
      longitude: 38.7868,
    });
    const calledUrl = new URL(String(fetchImpl.mock.calls[0][0]));
    expect(calledUrl.searchParams.get("filter")).toBe("countrycode:et");
    expect(calledUrl.searchParams.get("limit")).toBe("5");
  });

  it("handles empty search results cleanly", async () => {
    const fetchImpl = jest
      .fn<typeof fetch>()
      .mockResolvedValue(makeJsonResponse({ features: [] }));
    const provider = new GeoapifyLocationProvider({ apiKey: "test-key", fetchImpl });

    const results = await provider.search({ query: "NonExistentPlaceXYZ", limit: 5 });
    expect(results).toEqual([]);
  });

  it("resolves lookup by place_id and by reverse lat/lon", async () => {
    const fetchImpl = jest
      .fn<typeof fetch>()
      .mockResolvedValueOnce(makeJsonResponse({ features: [sampleFeature] }))
      .mockResolvedValueOnce(makeJsonResponse({ features: [sampleFeature] }));
    const provider = new GeoapifyLocationProvider({ apiKey: "test-key", fetchImpl });

    const byId = await provider.lookup({ placeId: "51abc123" });
    expect(byId?.provider_place_id).toBe("51abc123");
    expect(String(fetchImpl.mock.calls[0][0])).toContain("/v2/place-details");

    const byCoords = await provider.lookup({ latitude: 8.9978, longitude: 38.7868 });
    expect(byCoords?.city).toBe("Addis Ababa");
    expect(String(fetchImpl.mock.calls[1][0])).toContain("/v1/geocode/reverse");
  });

  it("throws LocationProviderError on HTTP failure", async () => {
    const fetchImpl = jest
      .fn<typeof fetch>()
      .mockResolvedValue(makeJsonResponse({ message: "Unauthorized" }, 401));
    const provider = new GeoapifyLocationProvider({ apiKey: "bad-key", fetchImpl });

    await expect(provider.search({ query: "Addis", limit: 5 })).rejects.toThrow(
      LocationProviderError,
    );
  });

  it("UnconfiguredLocationProvider throws explicit 503 error", async () => {
    const provider = new UnconfiguredLocationProvider();
    await expect(provider.search({ query: "Addis", limit: 5 })).rejects.toThrow(
      LocationProviderUnavailableError,
    );
    await expect(provider.lookup({ placeId: "51abc123" })).rejects.toThrow(
      LocationProviderUnavailableError,
    );
  });
});
