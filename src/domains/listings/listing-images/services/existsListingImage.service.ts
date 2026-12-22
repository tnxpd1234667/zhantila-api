import type { Transaction } from "sequelize";
import type { ObjectStorage } from "../../../../Infrastructure/object-storage";
import logger from "../../../../cross-cutting/logging/application-logging/logger";
import { ListingImageStorageMismatchError } from "../errors/listing.errors";
import type { ExistsListingImagesRepository } from "../repositories/existsListingImages.repository";

export class ExistsListingImageService {
  constructor(
    private readonly listingImagesRepository: ExistsListingImagesRepository,
    private readonly objectStorage: ObjectStorage,
  ) {}

  async existsListingImage(
    imageId: string,
    objectKey: string,
    transaction?: Transaction,
  ): Promise<boolean> {
    const image =
      await this.listingImagesRepository.getImageByIdAndObjectKey(
        imageId,
        objectKey,
        transaction,
      );

    const databaseExists = image !== null;
    let storageExists: boolean;

    try {
      storageExists = await this.objectStorage.exists(objectKey);
    } catch (error) {
      logger.error(
        {
          err: error,
          operation: "listing-images.exists",
          imageId,
        },
        "Failed to check listing image object existence",
      );
      throw error;
    }

    if (databaseExists === storageExists) {
      return databaseExists;
    }

    // A one-sided result usually means a partial upload/delete or an
    // out-of-band storage change; callers must treat this as inconsistent.
    logger.warn(
      {
        operation: "listing-images.exists",
        imageId,
        databaseExists,
        storageExists,
      },
      "Listing image metadata and object storage disagree",
    );

    throw new ListingImageStorageMismatchError();
  }
}
