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
import { GetListingImagesRepository } from "../../../../../../../src/domains/listings/listing-images/repositories/getListingImages.repository";
import {
  IMAGE_ID,
  LISTING_ID,
  OTHER_LISTING_ID,
} from "./listingImages.test-helpers";

describe("GetListingImagesRepository", () => {
  let repository: GetListingImagesRepository;
  let transaction: Transaction;

  beforeEach(() => {
    repository = new GetListingImagesRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("loads the image with the minimum display order", async () => {
    const image = { id: IMAGE_ID } as unknown as ListingImages;
    const findOneMock = jest
      .spyOn(ListingImages, "findOne")
      .mockResolvedValue(image as never);

    const result = await repository.getFirstImageByDisplayOrder(
      LISTING_ID,
      transaction,
    );

    expect(result).toBe(image);
    expect(findOneMock).toHaveBeenCalledWith({
      where: { listingId: LISTING_ID },
      order: [
        ["displayOrder", "ASC"],
        ["id", "ASC"],
      ],
      transaction,
    });
  });

  it("returns null when a listing has no primary image", async () => {
    jest.spyOn(ListingImages, "findOne").mockResolvedValue(null);

    await expect(
      repository.getFirstImageByDisplayOrder(LISTING_ID),
    ).resolves.toBeNull();
  });

  it("loads all images for one listing in deterministic order", async () => {
    const images = [{ id: IMAGE_ID }] as unknown as ListingImages[];
    const findAllMock = jest
      .spyOn(ListingImages, "findAll")
      .mockResolvedValue(images as never);

    const result = await repository.getImagesByListingId(
      LISTING_ID,
      transaction,
    );

    expect(result).toBe(images);
    expect(findAllMock).toHaveBeenCalledWith({
      where: { listingId: LISTING_ID },
      order: [
        ["displayOrder", "ASC"],
        ["id", "ASC"],
      ],
      transaction,
    });
  });

  it("loads images for multiple listings in one query", async () => {
    const images = [{ id: IMAGE_ID }] as unknown as ListingImages[];
    const findAllMock = jest
      .spyOn(ListingImages, "findAll")
      .mockResolvedValue(images as never);

    const result = await repository.getImagesByListingIds(
      [LISTING_ID, OTHER_LISTING_ID],
      transaction,
    );

    expect(result).toBe(images);
    expect(findAllMock).toHaveBeenCalledTimes(1);
    expect(findAllMock).toHaveBeenCalledWith({
      where: {
        listingId: { [Op.in]: [LISTING_ID, OTHER_LISTING_ID] },
      },
      order: [
        ["listingId", "ASC"],
        ["displayOrder", "ASC"],
        ["id", "ASC"],
      ],
      transaction,
    });
  });

  it("does not query for an empty listing id array", async () => {
    const findAllMock = jest.spyOn(ListingImages, "findAll");

    await expect(
      repository.getImagesByListingIds([], transaction),
    ).resolves.toEqual([]);

    expect(findAllMock).not.toHaveBeenCalled();
  });

  it("propagates database errors", async () => {
    const databaseError = new Error("database unavailable");
    jest
      .spyOn(ListingImages, "findAll")
      .mockRejectedValue(databaseError as never);

    await expect(
      repository.getImagesByListingId(LISTING_ID, transaction),
    ).rejects.toBe(databaseError);
  });
});
