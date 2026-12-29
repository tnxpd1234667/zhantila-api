import { Readable } from "node:stream";
import { describe, expect, it, jest, beforeEach } from "@jest/globals";
import { Shops } from "../../../../Infrastructure/postgres-sequelize/models/Shops";
import { UnconfiguredObjectStorage } from "../../../../Infrastructure/object-storage/UnconfiguredObjectStorage";
import { ForbiddenError } from "../../../users/errors/user.errors";
import {
  InvalidListingTransitionError,
  ListingNotFoundError,
} from "../../errors/listing.errors";
import { ListingImageNotFoundError } from "../../listing-images/errors/listing.errors";
import { ListingsService } from "../../services/listings.service";
import type { ListingsRepository } from "../../repositories/listings.repository";
import type { ListingImagesService } from "../../listing-images/services/listingImages.service";
import type { GetPermissionService } from "../../../../cross-cutting/authorization/service/getPermission.service";
import type { Sequelize } from "sequelize-typescript";

function makeListingRow(overrides: Record<string, unknown> = {}) {
  const now = new Date("2026-12-29T10:00:00.000Z");
  return {
    id: "listing-1",
    shopId: "shop-1",
    categoryId: "cat-1",
    displayName: "Ethiopian Cotton Scarf",
    description: "Handwoven scarf",
    tags: ["cotton", "scarf"],
    listingType: "product",
    listingStatus: "published",
    isResellerProgramActive: false,
    publishedAt: now,
    createdAt: now,
    updatedAt: now,
    shop: {
      id: "shop-1",
      ownerId: "owner-1",
      displayName: "Habesha Loom",
      status: "active",
    },
    category: {
      id: "cat-1",
      name: "Textiles",
    },
    product: {
      unitPrice: "450.00",
      stockQuantity: 12,
      bulkOnly: false,
      minOrderQuantity: 1,
      wholesaleTiers: [
        { id: "tier-2", minQuantity: 10, unitPrice: "390.00" },
        { id: "tier-1", minQuantity: 5, unitPrice: "420.00" },
      ],
    },
    ...overrides,
  };
}

function makeDeps() {
  const tx = {
    commit: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
    rollback: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
  };
  const sequelize = {
    transaction: jest.fn<() => Promise<typeof tx>>().mockResolvedValue(tx),
  } as unknown as Sequelize;

  const repository = {
    findAll: jest.fn(),
    findById: jest.fn(),
    createProductListing: jest.fn(),
    updateListing: jest.fn(),
    softDeleteListing: jest.fn(),
    findImageById: jest.fn(),
  } as unknown as jest.Mocked<ListingsRepository>;

  const listingImagesService = {
    getListingImagesByIds: jest.fn<() => Promise<unknown[]>>().mockResolvedValue([]),
    getAllListingImages: jest.fn<() => Promise<unknown[]>>().mockResolvedValue([]),
    uploadListingImages: jest.fn(),
    deleteListingImage: jest.fn(),
  } as unknown as jest.Mocked<ListingImagesService>;

  const getPermissionService = {
    getPermission: jest.fn<() => Promise<boolean>>().mockResolvedValue(true),
  } as unknown as jest.Mocked<GetPermissionService>;

  const service = new ListingsService(
    repository,
    listingImagesService,
    getPermissionService,
    sequelize,
  );

  return { service, repository, listingImagesService, getPermissionService, sequelize, tx };
}

describe("ListingsService", () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it("lists public published listings with sorted wholesale tiers and bulk-fetched images", async () => {
    const { service, repository, listingImagesService } = makeDeps();
    repository.findAll.mockResolvedValue({
      rows: [makeListingRow()] as never,
      total: 1,
    });
    listingImagesService.getListingImagesByIds.mockResolvedValue([
      {
        id: "img-1",
        listing_id: "listing-1",
        image_url: "https://cdn.example.com/1.jpg",
        display_order: 0,
        created_at: "2026-12-29T10:00:00.000Z",
      },
    ] as never);

    const result = await service.getAllListings({
      page: 1,
      limit: 20,
      order: "desc",
    });

    expect(repository.findAll).toHaveBeenCalledWith(
      expect.objectContaining({ publicOnly: true, page: 1, limit: 20 }),
    );
    expect(listingImagesService.getListingImagesByIds).toHaveBeenCalledWith(["listing-1"]);
    expect(result.meta).toEqual({ page: 1, limit: 20, total: 1 });
    expect(result.data[0].product?.unit_price).toBe("450.00");
    expect(result.data[0].product?.wholesale_tiers.map((t) => t.min_quantity)).toEqual([5, 10]);
    expect(result.data[0].images).toHaveLength(1);
  });

  it("hides draft listings from anonymous callers on getOneListing", async () => {
    const { service, repository } = makeDeps();
    repository.findById.mockResolvedValue(
      makeListingRow({ listingStatus: "draft" }) as never,
    );

    await expect(service.getOneListing("listing-1")).rejects.toThrow(ListingNotFoundError);
  });

  it("allows shop owner to read their own draft listing", async () => {
    const { service, repository } = makeDeps();
    repository.findById.mockResolvedValue(
      makeListingRow({ listingStatus: "draft" }) as never,
    );

    const dto = await service.getOneListing("listing-1", "owner-1");
    expect(dto.id).toBe("listing-1");
    expect(dto.listing_status).toBe("draft");
  });

  it("creates a product listing inside a transaction and commits", async () => {
    const { service, repository, tx } = makeDeps();
    jest.spyOn(Shops, "findByPk").mockResolvedValue({
      id: "shop-1",
      ownerId: "owner-1",
      deletedAt: null,
    } as never);
    repository.createProductListing.mockResolvedValue(
      makeListingRow({ listingStatus: "draft", publishedAt: null }) as never,
    );

    const dto = await service.createProductListing("owner-1", {
      shop_id: "shop-1",
      display_name: "Ethiopian Cotton Scarf",
      listing_type: "product",
      listing_status: "draft",
      is_reseller_program_active: false,
      product: {
        unit_price: "450.00",
        stock_quantity: 12,
        bulk_only: false,
        min_order_quantity: 1,
      },
    });

    expect(tx.commit).toHaveBeenCalledTimes(1);
    expect(tx.rollback).not.toHaveBeenCalled();
    expect(dto.product?.unit_price).toBe("450.00");
  });

  it("rejects invalid listing status transitions without committing", async () => {
    const { service, repository, tx } = makeDeps();
    repository.findById.mockResolvedValue(
      makeListingRow({ listingStatus: "suspended" }) as never,
    );

    await expect(
      service.updateListing("owner-1", "listing-1", {
        listing_status: "published",
      }),
    ).rejects.toThrow(InvalidListingTransitionError);
    expect(tx.commit).not.toHaveBeenCalled();
  });

  it("forbids non-owner without listing.update permission from uploading images", async () => {
    const { service, repository, getPermissionService } = makeDeps();
    repository.findById.mockResolvedValue(makeListingRow() as never);
    getPermissionService.getPermission.mockResolvedValue(false);

    await expect(
      service.uploadListingImages("other-user", "listing-1", []),
    ).rejects.toThrow(ForbiddenError);
  });

  it("throws ListingImageNotFoundError when deleting a missing image", async () => {
    const { service, repository } = makeDeps();
    repository.findById.mockResolvedValue(makeListingRow() as never);
    repository.findImageById.mockResolvedValue(null);

    await expect(
      service.deleteListingImage("owner-1", "listing-1", "missing-img"),
    ).rejects.toThrow(ListingImageNotFoundError);
  });

  it("returns all statuses including drafts when authenticated shop owner lists own shop", async () => {
    const { service, repository } = makeDeps();
    jest.spyOn(Shops, "findByPk").mockResolvedValue({
      id: "shop-1",
      ownerId: "owner-1",
      deletedAt: null,
    } as never);
    repository.findAll.mockResolvedValue({
      rows: [makeListingRow({ listingStatus: "draft" })] as never,
      total: 1,
    });

    const result = await service.getAllListings(
      { page: 1, limit: 20, order: "desc", shop_id: "shop-1" },
      "owner-1",
    );

    expect(repository.findAll).toHaveBeenCalledWith(
      expect.objectContaining({ publicOnly: false, shopId: "shop-1" }),
    );
    expect(result.data[0].listing_status).toBe("draft");
  });

  it("does not roll back or fail updateListing if post-commit image read fails, and marks images_unavailable", async () => {
    const { service, repository, listingImagesService, tx } = makeDeps();
    repository.findById.mockResolvedValue(makeListingRow() as never);
    repository.updateListing.mockResolvedValue(
      makeListingRow({ displayName: "Edited Scarf" }) as never,
    );
    listingImagesService.getAllListingImages.mockRejectedValue(
      new Error("Transient image read failure"),
    );

    const dto = await service.updateListing("owner-1", "listing-1", {
      display_name: "Edited Scarf",
    });

    expect(tx.commit).toHaveBeenCalledTimes(1);
    expect(tx.rollback).not.toHaveBeenCalled();
    expect(dto.display_name).toBe("Edited Scarf");
    expect(dto.images).toEqual([]);
    expect(dto.images_unavailable).toBe(true);
  });

  it("UnconfiguredObjectStorage fails with explicit 503 error", async () => {
    const storage = new UnconfiguredObjectStorage();
    const payload = Buffer.from("abc");
    await expect(
      storage.upload({
        key: "test.jpg",
        body: Readable.from(payload),
        contentType: "image/jpeg",
        sizeBytes: payload.byteLength,
      }),
    ).rejects.toMatchObject({ statusCode: 503, code: "LISTING_IMAGE_STORAGE_UNAVAILABLE" });
  });
});
