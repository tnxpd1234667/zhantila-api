import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { ObjectStorage } from "../../../../../../../src/Infrastructure/object-storage";
import { ListingImageStorageMismatchError } from "../../../../../../../src/domains/listings/listing-images/errors/listing.errors";
import type { ExistsListingImagesRepository } from "../../../../../../../src/domains/listings/listing-images/repositories/existsListingImages.repository";
import { ExistsListingImageService } from "../../../../../../../src/domains/listings/listing-images/services/existsListingImage.service";
import {
  buildImageRow,
  IMAGE_ID,
  OBJECT_KEY,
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

describe("ExistsListingImageService", () => {
  let service: ExistsListingImageService;
  let repository: jest.Mocked<ExistsListingImagesRepository>;
  let objectStorage: jest.Mocked<ObjectStorage>;

  beforeEach(() => {
    repository = {
      getImageByIdAndObjectKey: jest.fn(),
    } as unknown as jest.Mocked<ExistsListingImagesRepository>;

    objectStorage = {
      upload: jest.fn(),
      delete: jest.fn(),
      exists: jest.fn(),
      getPublicUrl: jest.fn(
        (key: string) => `https://cdn.example.com/${key}`,
      ),
    } as unknown as jest.Mocked<ObjectStorage>;

    service = new ExistsListingImageService(repository, objectStorage);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("returns true when both the record and object exist", async () => {
    repository.getImageByIdAndObjectKey.mockResolvedValue(
      buildImageRow(),
    );
    objectStorage.exists.mockResolvedValue(true);

    await expect(
      service.existsListingImage(IMAGE_ID, OBJECT_KEY),
    ).resolves.toBe(true);
  });

  it("returns false when neither the record nor object exists", async () => {
    repository.getImageByIdAndObjectKey.mockResolvedValue(null);
    objectStorage.exists.mockResolvedValue(false);

    await expect(
      service.existsListingImage(IMAGE_ID, OBJECT_KEY),
    ).resolves.toBe(false);
  });

  it("throws a mismatch when the record exists but the object is missing", async () => {
    repository.getImageByIdAndObjectKey.mockResolvedValue(
      buildImageRow(),
    );
    objectStorage.exists.mockResolvedValue(false);

    await expect(
      service.existsListingImage(IMAGE_ID, OBJECT_KEY),
    ).rejects.toBeInstanceOf(ListingImageStorageMismatchError);
  });

  it("throws a mismatch when the object exists but the record is missing", async () => {
    repository.getImageByIdAndObjectKey.mockResolvedValue(null);
    objectStorage.exists.mockResolvedValue(true);

    await expect(
      service.existsListingImage(IMAGE_ID, OBJECT_KEY),
    ).rejects.toBeInstanceOf(ListingImageStorageMismatchError);
  });

  it("propagates genuine storage errors instead of treating them as missing", async () => {
    const storageError = new Error("storage unavailable");
    repository.getImageByIdAndObjectKey.mockResolvedValue(
      buildImageRow(),
    );
    objectStorage.exists.mockRejectedValue(storageError);

    await expect(
      service.existsListingImage(IMAGE_ID, OBJECT_KEY),
    ).rejects.toBe(storageError);
  });
});
