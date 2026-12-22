import { Op, type Transaction } from "sequelize";
import { ListingImages } from "../../../../Infrastructure/postgres-sequelize/models/ListingImages";

export class DeleteListingImagesRepository {
  async getListingImage(
    listingId: string,
    imageId: string,
    transaction?: Transaction,
  ): Promise<ListingImages | null> {
    return ListingImages.findOne({
      where: {
        id: imageId,
        listingId,
      },
      transaction,
    });
  }

  async deleteImage(
    listingId: string,
    imageId: string,
    transaction: Transaction,
  ): Promise<number> {
    return ListingImages.destroy({
      where: {
        id: imageId,
        listingId,
      },
      transaction,
    });
  }

  async compactDisplayOrdersAfter(
    listingId: string,
    displayOrder: number,
    transaction: Transaction,
  ): Promise<void> {
    await ListingImages.increment(
      { displayOrder: -1 },
      {
        where: {
          listingId,
          displayOrder: { [Op.gt]: displayOrder },
        },
        transaction,
      },
    );
  }
}
