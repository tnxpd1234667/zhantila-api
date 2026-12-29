import { describe, expect, it, jest } from "@jest/globals";
import type Redis from "ioredis";
import type { ListingImagesService } from "../../../listings/listing-images/services/listingImages.service";
import type { ListingsRepository } from "../../../listings/repositories/listings.repository";
import { RecommendationBufferService } from "../../cache/recommendationBuffer.service";
import { UnconfiguredRecommendationProvider } from "../../provider/unconfiguredRecommendationProvider";
import { RecommendationsService } from "../../services/recommendations.service";
import type { RecommendationProvider } from "../../types/recommendations.types";

function makeListing(id: string, overrides: Record<string, unknown> = {}) {
  const now = new Date("2026-12-29T10:00:00.000Z");
  return {
    id,
    displayName: `Item ${id}`,
    description: "Test",
    tags: [],
    listingType: "product",
    listingStatus: "published",
    isResellerProgramActive: false,
    deletedAt: null,
    publishedAt: now,
    createdAt: now,
    updatedAt: now,
    shop: { id: "shop-1", displayName: "Shop", status: "active", deletedAt: null },
    category: { id: "cat-1", name: "Cat" },
    product: {
      unitPrice: "100.00",
      stockQuantity: 5,
      bulkOnly: false,
      minOrderQuantity: 1,
      wholesaleTiers: [],
    },
    ...overrides,
  };
}

describe("RecommendationsService & Redis buffer", () => {
  it("falls back explicitly to recent_eligible listings when Recombee is unconfigured", async () => {
    const repo = {
      findAll: jest.fn<ListingsRepository["findAll"]>().mockResolvedValue({
        rows: [
          makeListing("l1"),
          makeListing("l2", {
            product: {
              unitPrice: "50.00",
              stockQuantity: 0,
              bulkOnly: false,
              minOrderQuantity: 1,
              wholesaleTiers: [],
            },
          }),
        ] as never,
        total: 2,
      }),
      findById: jest.fn<ListingsRepository["findById"]>(),
    } as unknown as ListingsRepository;

    const images = {
      getListingImagesByIds: jest
        .fn<ListingImagesService["getListingImagesByIds"]>()
        .mockResolvedValue([]),
    } as unknown as ListingImagesService;

    const buffer = new RecommendationBufferService(null);
    const service = new RecommendationsService(
      new UnconfiguredRecommendationProvider(),
      buffer,
      repo,
      images,
    );

    const status = await service.getStatus();
    expect(status).toEqual({
      provider: "recombee",
      configured: false,
      cache_available: false,
    });

    const result = await service.getRecommendations({ page: 1, limit: 10 });
    expect(result.meta.source).toBe("recent_eligible");
    expect(result.meta.provider_configured).toBe(false);
    expect(result.meta.fallback_reason).toBe("provider_unconfigured");
    // Out-of-stock product excluded from eligible feed
    expect(result.data.map((d) => d.id)).toEqual(["l1"]);
    expect(images.getListingImagesByIds).toHaveBeenCalledWith(["l1"]);
  });

  it("preserves provider recommendation order, deduplicates, and buffers remainder", async () => {
    const provider: RecommendationProvider = {
      isConfigured: true,
      getRecommendations: jest
        .fn<RecommendationProvider["getRecommendations"]>()
        .mockResolvedValue({
          recommId: "rec-123",
          listingIds: ["b", "a", "b", "c"],
        }),
      getNextRecommendations: jest.fn<RecommendationProvider["getNextRecommendations"]>(),
    };

    const repo = {
      findAll: jest.fn<ListingsRepository["findAll"]>(),
      findById: jest
        .fn<ListingsRepository["findById"]>()
        .mockImplementation(async (id: string) => {
          if (id === "c") return makeListing("c", { listingStatus: "draft" }) as never;
          return makeListing(id) as never;
        }),
    } as unknown as ListingsRepository;

    const images = {
      getListingImagesByIds: jest
        .fn<ListingImagesService["getListingImagesByIds"]>()
        .mockResolvedValue([]),
    } as unknown as ListingImagesService;

    const exec = jest.fn<() => Promise<unknown[]>>().mockResolvedValue([]);
    const pipeline = {
      del: jest.fn().mockReturnThis(),
      rpush: jest.fn().mockReturnThis(),
      expire: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      exec,
    };
    const fakeRedis = {
      ping: jest.fn<() => Promise<string>>().mockResolvedValue("PONG"),
      get: jest.fn<() => Promise<string | null>>().mockResolvedValue(null),
      del: jest.fn<() => Promise<number>>().mockResolvedValue(1),
      pipeline: jest.fn(() => pipeline),
    } as unknown as Redis;

    const buffer = new RecommendationBufferService(fakeRedis);
    const service = new RecommendationsService(provider, buffer, repo, images);

    const result = await service.getRecommendations({
      userId: "user-1",
      page: 1,
      limit: 2,
    });

    expect(result.meta.source).toBe("recombee");
    expect(result.meta.recomm_id).toBe("rec-123");
    expect(result.data.map((d) => d.id)).toEqual(["b", "a"]);
    expect(pipeline.rpush).toHaveBeenCalledWith(expect.any(String), "c");
  });

  it("falls back cleanly to recent_eligible when configured provider fails", async () => {
    const provider: RecommendationProvider = {
      isConfigured: true,
      getRecommendations: jest
        .fn<RecommendationProvider["getRecommendations"]>()
        .mockRejectedValue(new Error("Recombee 503")),
      getNextRecommendations: jest.fn<RecommendationProvider["getNextRecommendations"]>(),
    };

    const repo = {
      findAll: jest.fn<ListingsRepository["findAll"]>().mockResolvedValue({
        rows: [makeListing("fallback-1")] as never,
        total: 1,
      }),
      findById: jest.fn<ListingsRepository["findById"]>(),
    } as unknown as ListingsRepository;

    const images = {
      getListingImagesByIds: jest
        .fn<ListingImagesService["getListingImagesByIds"]>()
        .mockResolvedValue([]),
    } as unknown as ListingImagesService;

    const service = new RecommendationsService(
      provider,
      new RecommendationBufferService(null),
      repo,
      images,
    );

    const result = await service.getRecommendations({
      userId: "user-1",
      page: 1,
      limit: 10,
    });
    expect(result.meta.source).toBe("recent_eligible");
    expect(result.meta.provider_configured).toBe(true);
    expect(result.meta.fallback_reason).toBe("provider_error");
    expect(result.data.map((d) => d.id)).toEqual(["fallback-1"]);
  });
});
