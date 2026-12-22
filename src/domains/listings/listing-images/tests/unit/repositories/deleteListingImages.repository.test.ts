import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import { Op, type Transaction } from "sequelize";
import { ListingImages } from "../../../../../../../src/Infrastructure/postgres-sequelize/models/ListingImages";
import { DeleteListingImagesRepository } from "../../../../../../../src/domains/listings/listing-images/repositories/deleteListingImages.repository";
import { IMAGE_ID, LISTING_ID } from "./listingImages.test-helpers";

describe("DeleteListingImagesRepository", () => {
  let repository: DeleteListingImagesRepository;
  let transaction: Transaction;

  beforeEach(() => {
    repository = new DeleteListingImagesRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("loads one image scoped to its listing", async () => {
    const image = { id: IMAGE_ID } as unknown as ListingImages;
    const findOneMock = jest
      .spyOn(ListingImages, "findOne")
      .mockResolvedValue(image as never);

    const result = await repository.getListingImage(
      LISTING_ID,
      IMAGE_ID,
      transaction,
    );

    expect(result).toBe(image);
    expect(findOneMock).toHaveBeenCalledWith({
      where: { id: IMAGE_ID, listingId: LISTING_ID },
      transaction,
    });
  });

  it("deletes one image scoped to the listing", async () => {
    const destroyMock = jest
      .spyOn(ListingImages, "destroy")
      .mockResolvedValue(1 as never);

    const result = await repository.deleteImage(
      LISTING_ID,
      IMAGE_ID,
      transaction,
    );

    expect(result).toBe(1);
    expect(destroyMock).toHaveBeenCalledWith({
      where: { id: IMAGE_ID, listingId: LISTING_ID },
      transaction,
    });
  });

  it("compacts display orders after a deletion", async () => {
    const incrementMock = jest
      .spyOn(ListingImages, "increment")
      .mockResolvedValue(undefined as never);

    await repository.compactDisplayOrdersAfter(
      LISTING_ID,
      1,
      transaction,
    );

    expect(incrementMock).toHaveBeenCalledWith(
      { displayOrder: -1 },
      {
        where: {
          listingId: LISTING_ID,
          displayOrder: { [Op.gt]: 1 },
        },
        transaction,
      },
    );
  });
});
