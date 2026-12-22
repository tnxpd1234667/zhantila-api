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
  ListingImageDeletionError,
  ListingImageNotFoundError,
  ListingImageStorageMismatchError,
} from "../../../../../../../src/domains/listings/listing-images/errors/listing.errors";
import type { DeleteListingImagesRepository } from "../../../../../../../src/domains/listings/listing-images/repositories/deleteListingImages.repository";
import { DeleteListingImagesService } from "../../../../../../../src/domains/listings/listing-images/services/deleteListingImages.service";
import {
  buildImageRow,
  createTransactionHarness,
  IMAGE_ID,
  LISTING_ID,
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

describe("DeleteListingImagesService", () => {
  let service: DeleteListingImagesService;
  let repository: jest.Mocked<DeleteListingImagesRepository>;
  let objectStorage: jest.Mocked<ObjectStorage>;
  let transaction: ReturnType<typeof createTransactionHarness>;

  beforeEach(() => {
    transaction = createTransactionHarness();

    repository = {
      getListingImage: jest.fn(),
      deleteImage: jest.fn(),
      compactDisplayOrdersAfter: jest.fn(),
    } as unknown as jest.Mocked<DeleteListingImagesRepository>;

    objectStorage = {
      upload: jest.fn(),
      delete: jest.fn(),
      exists: jest.fn(),
      getPublicUrl: jest.fn(
        (key: string) => `https://cdn.example.com/${key}`,
      ),
    } as unknown as jest.Mocked<ObjectStorage>;

    repository.deleteImage.mockResolvedValue(1);
    repository.compactDisplayOrdersAfter.mockResolvedValue(undefined);
    objectStorage.delete.mockResolvedValue(undefined);
    objectStorage.exists.mockResolvedValue(true);

    service = new DeleteListingImagesService(
      repository,
      objectStorage,
      transaction.sequelize,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("deletes the object, deletes the record, and compacts display order", async () => {
    const image = buildImageRow({ displayOrder: 2 });
    repository.getListingImage.mockResolvedValue(image);

    const result = await service.deleteListingImage(
      LISTING_ID,
      IMAGE_ID,
      OBJECT_KEY,
    );

    expect(repository.getListingImage).toHaveBeenCalledWith(
      LISTING_ID,
      IMAGE_ID,
      transaction.transaction,
    );
    expect(objectStorage.exists).toHaveBeenCalledWith(OBJECT_KEY);
    expect(objectStorage.delete).toHaveBeenCalledWith(OBJECT_KEY);
    expect(repository.deleteImage).toHaveBeenCalledWith(
      LISTING_ID,
      IMAGE_ID,
      transaction.transaction,
    );
    expect(repository.compactDisplayOrdersAfter).toHaveBeenCalledWith(
      LISTING_ID,
      2,
      transaction.transaction,
    );
    expect(transaction.commitMock).toHaveBeenCalledTimes(1);
    expect(transaction.rollbackMock).not.toHaveBeenCalled();
    expect(result).toEqual({ deleted: true });
  });

  it("rejects when the image does not belong to the listing", async () => {
    repository.getListingImage.mockResolvedValue(null);

    await expect(
      service.deleteListingImage(LISTING_ID, IMAGE_ID, OBJECT_KEY),
    ).rejects.toBeInstanceOf(ListingImageNotFoundError);

    expect(objectStorage.delete).not.toHaveBeenCalled();
    expect(repository.deleteImage).not.toHaveBeenCalled();
    expect(transaction.rollbackMock).toHaveBeenCalledTimes(1);
  });

  it("rejects when the supplied object key does not match the record", async () => {
    repository.getListingImage.mockResolvedValue(buildImageRow());

    await expect(
      service.deleteListingImage(
        LISTING_ID,
        IMAGE_ID,
        "listings/other.png",
      ),
    ).rejects.toBeInstanceOf(ListingImageStorageMismatchError);

    expect(objectStorage.exists).not.toHaveBeenCalled();
    expect(objectStorage.delete).not.toHaveBeenCalled();
    expect(repository.deleteImage).not.toHaveBeenCalled();
  });

  it("rejects when the database record exists but the object is missing", async () => {
    repository.getListingImage.mockResolvedValue(buildImageRow());
    objectStorage.exists.mockResolvedValue(false);

    await expect(
      service.deleteListingImage(LISTING_ID, IMAGE_ID, OBJECT_KEY),
    ).rejects.toBeInstanceOf(ListingImageStorageMismatchError);

    expect(objectStorage.delete).not.toHaveBeenCalled();
    expect(repository.deleteImage).not.toHaveBeenCalled();
  });

  it("leaves the database record untouched when storage deletion fails", async () => {
    repository.getListingImage.mockResolvedValue(buildImageRow());
    objectStorage.delete.mockRejectedValue(
      new Error("storage unavailable"),
    );

    await expect(
      service.deleteListingImage(LISTING_ID, IMAGE_ID, OBJECT_KEY),
    ).rejects.toBeInstanceOf(ListingImageDeletionError);

    expect(repository.deleteImage).not.toHaveBeenCalled();
    expect(transaction.rollbackMock).toHaveBeenCalledTimes(1);
    expect(transaction.commitMock).not.toHaveBeenCalled();
  });

  it("surfaces the inconsistency when database deletion fails after storage deletion", async () => {
    repository.getListingImage.mockResolvedValue(buildImageRow());
    repository.deleteImage.mockRejectedValue(new Error("delete failed"));

    const promise = service.deleteListingImage(
      LISTING_ID,
      IMAGE_ID,
      OBJECT_KEY,
    );

    await expect(promise).rejects.toBeInstanceOf(
      ListingImageDeletionError,
    );
    await expect(promise).rejects.toMatchObject({
      message:
        "The image object was deleted from storage, but its database record could not be deleted.",
    });
    expect(objectStorage.delete).toHaveBeenCalledWith(OBJECT_KEY);
    expect(transaction.rollbackMock).toHaveBeenCalledTimes(1);
    expect(transaction.commitMock).not.toHaveBeenCalled();
  });

  it("participates in an externally supplied transaction", async () => {
    repository.getListingImage.mockResolvedValue(buildImageRow());

    await service.deleteListingImage(
      LISTING_ID,
      IMAGE_ID,
      OBJECT_KEY,
      transaction.transaction,
    );

    expect(transaction.transactionMock).not.toHaveBeenCalled();
    expect(transaction.commitMock).not.toHaveBeenCalled();
    expect(transaction.rollbackMock).not.toHaveBeenCalled();
  });
});
