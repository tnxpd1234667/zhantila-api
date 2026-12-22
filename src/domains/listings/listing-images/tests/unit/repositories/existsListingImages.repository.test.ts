import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import { ListingImages } from "../../../../../../../src/Infrastructure/postgres-sequelize/models/ListingImages";
import { ExistsListingImagesRepository } from "../../../../../../../src/domains/listings/listing-images/repositories/existsListingImages.repository";
import { IMAGE_ID, OBJECT_KEY } from "./listingImages.test-helpers";

describe("ExistsListingImagesRepository", () => {
  let repository: ExistsListingImagesRepository;
  let transaction: Transaction;

  beforeEach(() => {
    repository = new ExistsListingImagesRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("loads one image by id and object key", async () => {
    const image = { id: IMAGE_ID } as unknown as ListingImages;
    const findOneMock = jest
      .spyOn(ListingImages, "findOne")
      .mockResolvedValue(image as never);

    const result = await repository.getImageByIdAndObjectKey(
      IMAGE_ID,
      OBJECT_KEY,
      transaction,
    );

    expect(result).toBe(image);
    expect(findOneMock).toHaveBeenCalledWith({
      where: { id: IMAGE_ID, objectKey: OBJECT_KEY },
      transaction,
    });
  });

  it("returns null when the record is missing", async () => {
    jest.spyOn(ListingImages, "findOne").mockResolvedValue(null);

    await expect(
      repository.getImageByIdAndObjectKey(IMAGE_ID, OBJECT_KEY),
    ).resolves.toBeNull();
  });
});
