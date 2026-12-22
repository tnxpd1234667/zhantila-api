import { Op, type Transaction } from "sequelize";
import { ListingImages } from "../../../../Infrastructure/postgres-sequelize/models/ListingImages";

export class GetListingImagesRepository {
  async getFirstImageByDisplayOrder(
    listingId: string,
    transaction?: Transaction,
  ): Promise<ListingImages | null> {
    return ListingImages.findOne({
      where: { listingId },
      order: [
        ["displayOrder", "ASC"],
        ["id", "ASC"],
      ],
      transaction,
    });
  }

  async getImagesByListingId(
    listingId: string,
    transaction?: Transaction,
  ): Promise<ListingImages[]> {
    return ListingImages.findAll({
      where: { listingId },
      order: [
        ["displayOrder", "ASC"],
        ["id", "ASC"],
      ],
      transaction,
    });
  }

  async getImagesByListingIds(
    listingIds: string[],
    transaction?: Transaction,
  ): Promise<ListingImages[]> {
    if (listingIds.length === 0) {
      return [];
    }

    return ListingImages.findAll({
      where: {
        listingId: { [Op.in]: listingIds },
      },
      order: [
        ["listingId", "ASC"],
        ["displayOrder", "ASC"],
        ["id", "ASC"],
      ],
      transaction,
    });
  }
}
