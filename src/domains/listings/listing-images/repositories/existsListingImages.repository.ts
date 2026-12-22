import type { Transaction } from "sequelize";
import { ListingImages } from "../../../../Infrastructure/postgres-sequelize/models/ListingImages";

export class ExistsListingImagesRepository {
  async getImageByIdAndObjectKey(
    imageId: string,
    objectKey: string,
    transaction?: Transaction,
  ): Promise<ListingImages | null> {
    return ListingImages.findOne({
      where: {
        id: imageId,
        objectKey,
      },
      transaction,
    });
  }
}
