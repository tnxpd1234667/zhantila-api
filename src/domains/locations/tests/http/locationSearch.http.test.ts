import { afterEach, describe, expect, it, jest } from "@jest/globals";
import express from "express";
import type { Server } from "node:http";
import { errorHandler } from "../../../../cross-cutting/error_handling/error-handler";
import { LocationSearchController } from "../../controllers/locationSearch.controller";
import {
  LocationProviderError,
  LocationProviderUnavailableError,
  type LocationProvider,
  type NormalizedLocation,
} from "../../provider/locationProvider.types";
import { createLocationSearchRoutes } from "../../routes/locationSearch.route";

const sampleLocation: NormalizedLocation = {
  provider: "geoapify",
  provider_place_id: "51abc123",
  display_name: "Bole",
  formatted_address: "Bole, Addis Ababa, Ethiopia",
  city: "Addis Ababa",
  state: "Addis Ababa",
  country: "Ethiopia",
  country_code: "ET",
  latitude: 8.9978,
  longitude: 38.7868,
  result_type: "suburb",
  attribution: "Powered by Geoapify | © OpenStreetMap contributors",
};

function createTestServer(provider: LocationProvider): Promise<{ server: Server; baseUrl: string }> {
  const app = express();
  const controller = new LocationSearchController(provider);
  app.use("/api/v1/locations", createLocationSearchRoutes(controller));
  app.use(errorHandler);

  return new Promise((resolve) => {
    const server = app.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        throw new Error("Unexpected server address.");
      }
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}/api/v1/locations` });
    });
  });
}

function closeServer(server: Server | null): Promise<void> {
  if (!server) return Promise.resolve();
  return new Promise((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
}

describe("locationSearch HTTP routes (req.validated.query)", () => {
  let activeServer: Server | null = null;

  afterEach(async () => {
    await closeServer(activeServer);
    activeServer = null;
  });

  it("applies default limit=5 on search when limit is omitted", async () => {
    const provider: LocationProvider = {
      search: jest.fn<LocationProvider["search"]>().mockResolvedValue([sampleLocation]),
      lookup: jest.fn<LocationProvider["lookup"]>().mockResolvedValue(null),
    };
    const { server, baseUrl } = await createTestServer(provider);
    activeServer = server;

    const res = await fetch(`${baseUrl}/search?q=Bole`);
    const body = (await res.json()) as { success: boolean; data: NormalizedLocation[] };

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data).toHaveLength(1);
    expect(provider.search).toHaveBeenCalledWith({
      query: "Bole",
      limit: 5,
    });
  });

  it("coerces explicit limit and uppercases country_code on search", async () => {
    const provider: LocationProvider = {
      search: jest.fn<LocationProvider["search"]>().mockResolvedValue([sampleLocation]),
      lookup: jest.fn<LocationProvider["lookup"]>().mockResolvedValue(null),
    };
    const { server, baseUrl } = await createTestServer(provider);
    activeServer = server;

    const res = await fetch(`${baseUrl}/search?q=Bole&limit=3&country_code=et`);
    expect(res.status).toBe(200);
    expect(provider.search).toHaveBeenCalledWith({
      query: "Bole",
      limit: 3,
      countryCode: "ET",
    });
  });

  it("resolves lookup by place_id", async () => {
    const provider: LocationProvider = {
      search: jest.fn<LocationProvider["search"]>().mockResolvedValue([]),
      lookup: jest.fn<LocationProvider["lookup"]>().mockResolvedValue(sampleLocation),
    };
    const { server, baseUrl } = await createTestServer(provider);
    activeServer = server;

    const res = await fetch(`${baseUrl}/lookup?place_id=51abc123`);
    const body = (await res.json()) as { data: NormalizedLocation };

    expect(res.status).toBe(200);
    expect(body.data.provider_place_id).toBe("51abc123");
    expect(provider.lookup).toHaveBeenCalledWith({ placeId: "51abc123" });
  });

  it("coerces lat and lon to numbers on lookup", async () => {
    const provider: LocationProvider = {
      search: jest.fn<LocationProvider["search"]>().mockResolvedValue([]),
      lookup: jest.fn<LocationProvider["lookup"]>().mockResolvedValue(sampleLocation),
    };
    const { server, baseUrl } = await createTestServer(provider);
    activeServer = server;

    const res = await fetch(`${baseUrl}/lookup?lat=8.9978&lon=38.7868`);
    expect(res.status).toBe(200);
    expect(provider.lookup).toHaveBeenCalledWith({
      latitude: 8.9978,
      longitude: 38.7868,
    });
  });

  it("rejects incomplete or invalid coordinates with 400 VALIDATION_ERROR", async () => {
    const provider: LocationProvider = {
      search: jest.fn<LocationProvider["search"]>().mockResolvedValue([]),
      lookup: jest.fn<LocationProvider["lookup"]>().mockResolvedValue(null),
    };
    const { server, baseUrl } = await createTestServer(provider);
    activeServer = server;

    const partial = await fetch(`${baseUrl}/lookup?lat=8.9978`);
    expect(partial.status).toBe(400);

    const outOfRange = await fetch(`${baseUrl}/lookup?lat=999&lon=38.7868`);
    expect(outOfRange.status).toBe(400);

    const empty = await fetch(`${baseUrl}/lookup`);
    expect(empty.status).toBe(400);
    expect(provider.lookup).not.toHaveBeenCalled();
  });

  it("returns 502 and 503 for provider errors and unconfigured provider", async () => {
    const failingProvider: LocationProvider = {
      search: jest
        .fn<LocationProvider["search"]>()
        .mockRejectedValue(new LocationProviderError("Upstream timeout")),
      lookup: jest
        .fn<LocationProvider["lookup"]>()
        .mockRejectedValue(new LocationProviderUnavailableError()),
    };
    const { server, baseUrl } = await createTestServer(failingProvider);
    activeServer = server;

    const searchRes = await fetch(`${baseUrl}/search?q=Addis`);
    expect(searchRes.status).toBe(502);

    const lookupRes = await fetch(`${baseUrl}/lookup?place_id=51abc123`);
    expect(lookupRes.status).toBe(503);
  });
});
