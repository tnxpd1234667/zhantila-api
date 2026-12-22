import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import { ApplicationError } from "../../../../../../../src/cross-cutting/error_handling/application-error";
import {
  removeTemporaryFiles,
  verifyImageFiles,
} from "../../../../../../../src/Infrastructure/file-upload";
import type {
  ObjectStorage,
  UploadObjectInput,
} from "../../../../../../../src/Infrastructure/object-storage";
import type { ListingImages } from "../../../../../../../src/Infrastructure/postgres-sequelize/models/ListingImages";
import {
  ListingImagePersistenceError,
  ListingImageUploadError,
  ListingImageValidationError,
} from "../../../../../../../src/domains/listings/listing-images/errors/listing.errors";
import type { UploadListingImagesRepository } from "../../../../../../../src/domains/listings/listing-images/repositories/uploadListingImages.repository";
import { UploadListingImagesService } from "../../../../../../../src/domains/listings/listing-images/services/uploadListingImages.service";
import {
  buildFile,
  buildVerifiedFile,
  createTransactionHarness,
  LISTING_ID,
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

jest.mock("../../../../../../../src/Infrastructure/file-upload", () => ({
  verifyImageFiles: jest.fn(),
  removeTemporaryFiles: jest.fn(),
}));

jest.mock("node:fs", () => {
  const actual = jest.requireActual<typeof import("node:fs")>("node:fs");
  const { Readable } =
    jest.requireActual<typeof import("node:stream")>("node:stream");

  return {
    ...actual,
    createReadStream: () => Readable.from([]),
  };
});

const verifyImageFilesMock =
  verifyImageFiles as jest.MockedFunction<typeof verifyImageFiles>;
const removeTemporaryFilesMock =
  removeTemporaryFiles as jest.MockedFunction<typeof removeTemporaryFiles>;

describe("UploadListingImagesService", () => {
  let service: UploadListingImagesService;
  let repository: jest.Mocked<UploadListingImagesRepository>;
  let objectStorage: jest.Mocked<ObjectStorage>;
  let transaction: ReturnType<typeof createTransactionHarness>;

  beforeEach(() => {
    transaction = createTransactionHarness();

    repository = {
      getMaxDisplayOrder: jest.fn(),
      createImages: jest.fn(),
      shiftDisplayOrders: jest.fn(),
    } as unknown as jest.Mocked<UploadListingImagesRepository>;

    objectStorage = {
      upload: jest.fn(),
      delete: jest.fn(),
      exists: jest.fn(),
      getPublicUrl: jest.fn(
        (key: string) => `https://cdn.example.com/${key}`,
      ),
    } as unknown as jest.Mocked<ObjectStorage>;

    repository.getMaxDisplayOrder.mockResolvedValue(-1);
    repository.createImages.mockImplementation(async (rows) =>
      rows.map((row) => ({ ...row }) as unknown as ListingImages),
    );
    repository.shiftDisplayOrders.mockResolvedValue(undefined);

    objectStorage.upload.mockResolvedValue(undefined);
    objectStorage.delete.mockResolvedValue(undefined);

    removeTemporaryFilesMock.mockResolvedValue(undefined);

    service = new UploadListingImagesService(
      repository,
      objectStorage,
      transaction.sequelize,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("uploads one image and returns its public URL", async () => {
    const file = buildFile();
    verifyImageFilesMock.mockResolvedValue([buildVerifiedFile(file)]);

    const result = await service.uploadListingImages(LISTING_ID, [file]);

    expect(objectStorage.upload).toHaveBeenCalledTimes(1);
    const upload = objectStorage.upload.mock
      .calls[0][0] as UploadObjectInput;
    expect(upload.key).toMatch(
      new RegExp(`^listings/${LISTING_ID}/[0-9a-f-]+\\.png$`),
    );
    expect(upload.contentType).toBe("image/png");
    expect(upload.sizeBytes).toBe(128);

    expect(repository.createImages).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          listingId: LISTING_ID,
          objectKey: upload.key,
          displayOrder: 0,
        }),
      ],
      transaction.transaction,
    );
    expect(transaction.commitMock).toHaveBeenCalledTimes(1);
    expect(transaction.rollbackMock).not.toHaveBeenCalled();
    expect(result).toHaveLength(1);
    expect(result[0].image_url).toBe(
      `https://cdn.example.com/${upload.key}`,
    );
    expect(result[0]).not.toHaveProperty("object_key");
    expect(removeTemporaryFilesMock).toHaveBeenCalledWith([file]);
  });

  it("uploads multiple images and preserves batch order", async () => {
    const files = [
      buildFile("first.png"),
      buildFile("second.png"),
      buildFile("third.png"),
    ];
    verifyImageFilesMock.mockResolvedValue(files.map(buildVerifiedFile));

    const result = await service.uploadListingImages(LISTING_ID, files);

    const rows = repository.createImages.mock.calls[0][0];
    expect(rows.map((row) => row.displayOrder)).toEqual([0, 1, 2]);
    expect(new Set(rows.map((row) => row.objectKey)).size).toBe(3);
    expect(result.map((image) => image.display_order)).toEqual([0, 1, 2]);
    expect(objectStorage.upload).toHaveBeenCalledTimes(3);
  });

  it("rejects more than five images in one request", async () => {
    const files = Array.from({ length: 6 }, (_, index) =>
      buildFile(`image-${index}.png`),
    );

    await expect(
      service.uploadListingImages(LISTING_ID, files),
    ).rejects.toBeInstanceOf(ListingImageValidationError);

    expect(verifyImageFilesMock).not.toHaveBeenCalled();
    expect(objectStorage.upload).not.toHaveBeenCalled();
    expect(repository.createImages).not.toHaveBeenCalled();
    expect(removeTemporaryFilesMock).toHaveBeenCalledWith(files);
  });

  it("rejects an empty upload", async () => {
    await expect(
      service.uploadListingImages(LISTING_ID, []),
    ).rejects.toBeInstanceOf(ListingImageValidationError);

    expect(removeTemporaryFilesMock).toHaveBeenCalledWith([]);
  });

  it("rejects an invalid display order", async () => {
    const file = buildFile();

    await expect(
      service.uploadListingImages(LISTING_ID, [file], -1),
    ).rejects.toBeInstanceOf(ListingImageValidationError);

    expect(removeTemporaryFilesMock).toHaveBeenCalledWith([file]);
  });

  it("appends after existing images when display order is omitted", async () => {
    const files = [buildFile("first.png"), buildFile("second.png")];
    verifyImageFilesMock.mockResolvedValue(files.map(buildVerifiedFile));
    repository.getMaxDisplayOrder.mockResolvedValue(4);

    await service.uploadListingImages(LISTING_ID, files);

    expect(repository.getMaxDisplayOrder).toHaveBeenCalledWith(
      LISTING_ID,
      transaction.transaction,
    );
    expect(repository.shiftDisplayOrders).not.toHaveBeenCalled();
    expect(
      repository.createImages.mock.calls[0][0].map(
        (row) => row.displayOrder,
      ),
    ).toEqual([5, 6]);
  });

  it("shifts existing images when an explicit display order is supplied", async () => {
    const files = [buildFile("first.png"), buildFile("second.png")];
    verifyImageFilesMock.mockResolvedValue(files.map(buildVerifiedFile));

    await service.uploadListingImages(LISTING_ID, files, 2);

    expect(repository.shiftDisplayOrders).toHaveBeenCalledWith(
      LISTING_ID,
      2,
      2,
      transaction.transaction,
    );
    expect(repository.getMaxDisplayOrder).not.toHaveBeenCalled();
    expect(
      repository.createImages.mock.calls[0][0].map(
        (row) => row.displayOrder,
      ),
    ).toEqual([2, 3]);
  });

  it("removes already uploaded objects when a later upload fails", async () => {
    const files = [buildFile("first.png"), buildFile("second.png")];
    verifyImageFilesMock.mockResolvedValue(files.map(buildVerifiedFile));
    objectStorage.upload
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("storage unavailable"));

    await expect(
      service.uploadListingImages(LISTING_ID, files),
    ).rejects.toBeInstanceOf(ListingImageUploadError);

    const firstKey = (
      objectStorage.upload.mock.calls[0][0] as UploadObjectInput
    ).key;
    expect(objectStorage.delete).toHaveBeenCalledWith(firstKey);
    expect(repository.createImages).not.toHaveBeenCalled();
    expect(removeTemporaryFilesMock).toHaveBeenCalledWith(files);
  });

  it("removes uploaded objects and rolls back when persistence fails", async () => {
    const file = buildFile();
    verifyImageFilesMock.mockResolvedValue([buildVerifiedFile(file)]);
    repository.createImages.mockRejectedValue(new Error("insert failed"));

    await expect(
      service.uploadListingImages(LISTING_ID, [file]),
    ).rejects.toBeInstanceOf(ListingImagePersistenceError);

    const uploadedKey = (
      objectStorage.upload.mock.calls[0][0] as UploadObjectInput
    ).key;
    expect(objectStorage.delete).toHaveBeenCalledWith(uploadedKey);
    expect(transaction.rollbackMock).toHaveBeenCalledTimes(1);
    expect(transaction.commitMock).not.toHaveBeenCalled();
    expect(removeTemporaryFilesMock).toHaveBeenCalledWith([file]);
  });

  it("does not upload when content verification fails", async () => {
    const file = buildFile("fake.png");
    const validationError = new ApplicationError("not an image", {
      statusCode: 400,
      code: "INVALID_IMAGE_CONTENT",
    });
    verifyImageFilesMock.mockRejectedValue(validationError);

    await expect(
      service.uploadListingImages(LISTING_ID, [file]),
    ).rejects.toBe(validationError);

    expect(objectStorage.upload).not.toHaveBeenCalled();
    expect(removeTemporaryFilesMock).toHaveBeenCalledWith([file]);
  });

  it("participates in an externally supplied transaction", async () => {
    const file = buildFile();
    verifyImageFilesMock.mockResolvedValue([buildVerifiedFile(file)]);

    await service.uploadListingImages(
      LISTING_ID,
      [file],
      undefined,
      transaction.transaction,
    );

    expect(transaction.transactionMock).not.toHaveBeenCalled();
    expect(repository.createImages).toHaveBeenCalledWith(
      expect.any(Array),
      transaction.transaction,
    );
    expect(transaction.commitMock).not.toHaveBeenCalled();
    expect(transaction.rollbackMock).not.toHaveBeenCalled();
  });
});
