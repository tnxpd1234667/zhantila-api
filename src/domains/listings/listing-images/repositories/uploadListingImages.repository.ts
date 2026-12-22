import { Op, type Transaction } from "sequelize";
import { ListingImages } from "../../../../Infrastructure/postgres-sequelize/models/ListingImages";
import type { NewListingImageRow } from "../types/listingImages.type";

export class UploadListingImagesRepository {
  async getMaxDisplayOrder(
    listingId: string,
    transaction?: Transaction,
  ): Promise<number> {
    const maximum = await ListingImages.max("displayOrder", {
      where: { listingId },
      transaction,
    });

    if (maximum === null || maximum === undefined) {
      return -1;
    }

    return Number(maximum);
  }

  async createImages(
    rows: NewListingImageRow[],
    transaction: Transaction,
  ): Promise<ListingImages[]> {
    return ListingImages.bulkCreate(rows, {
      transaction,
      returning: true,
    });
  }

  async shiftDisplayOrders(
    listingId: string,
    fromDisplayOrder: number,
    offset: number,
    transaction: Transaction,
  ): Promise<void> {
    await ListingImages.increment(
      { displayOrder: offset },
      {
        where: {
          listingId,
          displayOrder: { [Op.gte]: fromDisplayOrder },
        },
        transaction,
      },
    );
  }
}
