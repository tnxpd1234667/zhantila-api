import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { ObjectStorage } from "../../../../../../../src/Infrastructure/object-storage";
import {
  ListingImageNotFoundError,
  ListingImageReadError,
} from "../../../../../../../src/domains/listings/listing-images/errors/listing.errors";
import type { GetListingImagesRepository } from "../../../../../../../src/domains/listings/listing-images/repositories/getListingImages.repository";
import { GetListingImagesService } from "../../../../../../../src/domains/listings/listing-images/services/getListingImages.service";
import {
  buildImageRow,
  IMAGE_ID,
  LISTING_ID,
  OBJECT_KEY,
  OTHER_LISTING_ID,
} from "./listingImages.test-helpers";

jest.mock(
  "../../../../../../../src/cross-cutting/logging/application-logging/logger",
  () => ({
    __esModule: true,
    default: {
      info: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
      debug: jest.fn(),
    },
  }),
);

describe("GetListingImagesService", () => {
  let service: GetListingImagesService;
  let repository: jest.Mocked<GetListingImagesRepository>;
  let objectStorage: jest.Mocked<ObjectStorage>;

  beforeEach(() => {
    repository = {
      getFirstImageByDisplayOrder: jest.fn(),
      getImagesByListingId: jest.fn(),
      getImagesByListingIds: jest.fn(),
    } as unknown as jest.Mocked<GetListingImagesRepository>;

    objectStorage = {
      upload: jest.fn(),
      delete: jest.fn(),
      exists: jest.fn(),
      getPublicUrl: jest.fn(
        (key: string) => `https://cdn.example.com/${key}`,
      ),
    } as unknown as jest.Mocked<ObjectStorage>;

    service = new GetListingImagesService(repository, objectStorage);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("getOneListingImage", () => {
    it("returns the image with the minimum display order", async () => {
      const image = buildImageRow({ displayOrder: 1 });
      repository.getFirstImageByDisplayOrder.mockResolvedValue(image);

      const result = await service.getOneListingImage(LISTING_ID);

      expect(repository.getFirstImageByDisplayOrder).toHaveBeenCalledWith(
        LISTING_ID,
        undefined,
      );
      expect(result).toEqual({
        id: IMAGE_ID,
        listing_id: LISTING_ID,
        image_url: `https://cdn.example.com/${OBJECT_KEY}`,
        display_order: 1,
        created_at: image.createdAt,
      });
    });

    it("throws a not-found error when the listing has no images", async () => {
      repository.getFirstImageByDisplayOrder.mockResolvedValue(null);

      await expect(
        service.getOneListingImage(LISTING_ID),
      ).rejects.toBeInstanceOf(ListingImageNotFoundError);
    });

    it("wraps unexpected read failures", async () => {
      const databaseError = new Error("database unavailable");
      repository.getFirstImageByDisplayOrder.mockRejectedValue(
        databaseError,
      );

      const promise = service.getOneListingImage(LISTING_ID);

      await expect(promise).rejects.toBeInstanceOf(ListingImageReadError);
      await expect(promise).rejects.toMatchObject({
        cause: databaseError,
      });
    });
  });

  describe("getAllListingImages", () => {
    it("returns every image with a generated public URL", async () => {
      const images = [
        buildImageRow({ id: "image-1", displayOrder: 0 }),
        buildImageRow({ id: "image-2", displayOrder: 1 }),
      ];
      repository.getImagesByListingId.mockResolvedValue(images);

      const result = await service.getAllListingImages(LISTING_ID);

      expect(result).toHaveLength(2);
      expect(result[0].image_url).toBe(
        `https://cdn.example.com/${OBJECT_KEY}`,
      );
      expect(objectStorage.getPublicUrl).toHaveBeenCalledTimes(2);
    });

    it("returns an empty array when there are no images", async () => {
      repository.getImagesByListingId.mockResolvedValue([]);

      await expect(
        service.getAllListingImages(LISTING_ID),
      ).resolves.toEqual([]);
    });
  });

  describe("getListingImagesByIds", () => {
    it("queries multiple listings in one repository operation", async () => {
      const images = [
        buildImageRow({
          id: "image-1",
          listingId: LISTING_ID,
          displayOrder: 0,
        }),
        buildImageRow({
          id: "image-2",
          listingId: OTHER_LISTING_ID,
          displayOrder: 0,
        }),
      ];
      repository.getImagesByListingIds.mockResolvedValue(images);

      const result = await service.getListingImagesByIds([
        LISTING_ID,
        OTHER_LISTING_ID,
      ]);

      expect(repository.getImagesByListingIds).toHaveBeenCalledTimes(1);
      expect(result.map((image) => image.listing_id)).toEqual([
        LISTING_ID,
        OTHER_LISTING_ID,
      ]);
      expect(result[0].image_url).toBe(
        `https://cdn.example.com/${OBJECT_KEY}`,
      );
    });

    it("returns an empty array without querying for empty input", async () => {
      await expect(
        service.getListingImagesByIds([]),
      ).resolves.toEqual([]);

      expect(repository.getImagesByListingIds).not.toHaveBeenCalled();
    });
  });
});
