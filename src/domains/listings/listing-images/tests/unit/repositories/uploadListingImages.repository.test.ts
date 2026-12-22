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
import { UploadListingImagesRepository } from "../../../../../../../src/domains/listings/listing-images/repositories/uploadListingImages.repository";
import {
  buildRow,
  LISTING_ID,
} from "./listingImages.test-helpers";

describe("UploadListingImagesRepository", () => {
  let repository: UploadListingImagesRepository;
  let transaction: Transaction;

  beforeEach(() => {
    repository = new UploadListingImagesRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("returns -1 when a listing has no images", async () => {
    const maxMock = jest
      .spyOn(ListingImages, "max")
      .mockResolvedValue(null as never);

    await expect(
      repository.getMaxDisplayOrder(LISTING_ID, transaction),
    ).resolves.toBe(-1);

    expect(maxMock).toHaveBeenCalledWith("displayOrder", {
      where: { listingId: LISTING_ID },
      transaction,
    });
  });

  it("returns the numeric maximum display order", async () => {
    jest.spyOn(ListingImages, "max").mockResolvedValue("7" as never);

    await expect(
      repository.getMaxDisplayOrder(LISTING_ID, transaction),
    ).resolves.toBe(7);
  });

  it("creates image rows with the supplied transaction", async () => {
    const rows = [buildRow(), buildRow({ displayOrder: 1 })];
    const created = rows as unknown as ListingImages[];
    const bulkCreateMock = jest
      .spyOn(ListingImages, "bulkCreate")
      .mockResolvedValue(created as never);

    const result = await repository.createImages(rows, transaction);

    expect(result).toBe(created);
    expect(bulkCreateMock).toHaveBeenCalledWith(rows, {
      transaction,
      returning: true,
    });
  });

  it("shifts existing display orders to make room for an insertion", async () => {
    const incrementMock = jest
      .spyOn(ListingImages, "increment")
      .mockResolvedValue(undefined as never);

    await repository.shiftDisplayOrders(
      LISTING_ID,
      2,
      3,
      transaction,
    );

    expect(incrementMock).toHaveBeenCalledWith(
      { displayOrder: 3 },
      {
        where: {
          listingId: LISTING_ID,
          displayOrder: { [Op.gte]: 2 },
        },
        transaction,
      },
    );
  });
});
