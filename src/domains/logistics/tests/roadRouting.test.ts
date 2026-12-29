import {
  GeoapifyRoutingProvider,
  UnconfiguredRoutingProvider,
} from "../provider/roadRoutingProvider";

describe("GeoapifyRoutingProvider & fail-closed road routing", () => {
  it("fails closed with 503 when unconfigured (no Haversine fallback)", async () => {
    const provider = new UnconfiguredRoutingProvider();
    await expect(
      provider.calculateRoadRoute(
        { lat: 9.0, lng: 38.75 },
        { lat: 9.01, lng: 38.76 },
      ),
    ).rejects.toMatchObject({
      statusCode: 503,
      code: "ROUTING_PROVIDER_UNCONFIGURED",
    });
  });

  it("requests lat,lon waypoints and returns rounded road meters + provider ref", async () => {
    let capturedUrl = "";
    const fetchMock: typeof fetch = async (input) => {
      capturedUrl = String(input);
      return new Response(
        JSON.stringify({
          features: [{ properties: { distance: 2345.6, time: 412.2 } }],
        }),
        { status: 200, headers: { "x-request-id": "req-geo-123" } },
      );
    };

    const provider = new GeoapifyRoutingProvider({
      apiKey: "test-key",
      fetchImpl: fetchMock,
    });
    const res = await provider.calculateRoadRoute(
      { lat: 8.9806, lng: 38.7578 },
      { lat: 9.0108, lng: 38.7613 },
    );

    expect(capturedUrl).toContain("/v1/routing?");
    expect(capturedUrl).toContain(encodeURIComponent("8.9806,38.7578|9.0108,38.7613"));
    expect(capturedUrl).toContain("mode=drive");
    expect(res.distanceMeters).toBe(2346);
    expect(res.durationSeconds).toBe(412);
    expect(res.calculationMethod).toBe("road_routing");
    expect(res.provider).toBe("geoapify");
    expect(res.providerReference).toBe("req-geo-123");
  });

  it("returns 422 ROUTE_NOT_FOUND when Geoapify returns no features or invalid distance", async () => {
    const emptyFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ features: [] }), { status: 200 });
    const badDistFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({ features: [{ properties: { distance: -5 } }] }),
        { status: 200 },
      );

    await expect(
      new GeoapifyRoutingProvider({ apiKey: "k", fetchImpl: emptyFetch }).calculateRoadRoute(
        { lat: 9, lng: 38 },
        { lat: 9.1, lng: 38.1 },
      ),
    ).rejects.toMatchObject({ statusCode: 422, code: "ROUTE_NOT_FOUND" });

    await expect(
      new GeoapifyRoutingProvider({ apiKey: "k", fetchImpl: badDistFetch }).calculateRoadRoute(
        { lat: 9, lng: 38 },
        { lat: 9.1, lng: 38.1 },
      ),
    ).rejects.toMatchObject({ statusCode: 422, code: "ROUTE_NOT_FOUND" });
  });

  it("returns 502 on HTTP errors and 504 on timeout", async () => {
    const errFetch: typeof fetch = async () => new Response("err", { status: 500 });
    await expect(
      new GeoapifyRoutingProvider({ apiKey: "k", fetchImpl: errFetch }).calculateRoadRoute(
        { lat: 9, lng: 38 },
        { lat: 9.1, lng: 38.1 },
      ),
    ).rejects.toMatchObject({ statusCode: 502, code: "ROUTING_PROVIDER_ERROR" });

    const abortFetch: typeof fetch = async (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const e = new Error("aborted");
          e.name = "AbortError";
          reject(e);
        });
      });
    await expect(
      new GeoapifyRoutingProvider({
        apiKey: "k",
        fetchImpl: abortFetch,
      }).calculateRoadRoute({ lat: 9, lng: 38 }, { lat: 9.1, lng: 38.1 }, { timeoutMs: 15 }),
    ).rejects.toMatchObject({ statusCode: 504, code: "ROUTING_PROVIDER_TIMEOUT" });
  });
});
