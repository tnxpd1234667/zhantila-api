import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { ObjectStorage } from "../../../../Infrastructure/object-storage";
import { ApplicationError } from "../../../../cross-cutting/error_handling/application-error";
import logger from "../../../../cross-cutting/logging/application-logging/logger";
import {
  ListingImageDeletionError,
  ListingImageNotFoundError,
  ListingImageStorageMismatchError,
} from "../errors/listing.errors";
import type { DeleteListingImagesRepository } from "../repositories/deleteListingImages.repository";
import type { DeleteListingImageResponse } from "../response-schemas/listingImages.schema";

export class DeleteListingImagesService {
  constructor(
    private readonly listingImagesRepository: DeleteListingImagesRepository,
    private readonly objectStorage: ObjectStorage,
    private readonly sequelize: Sequelize,
  ) {}

  async deleteListingImage(
    listingId: string,
    imageId: string,
    objectKey: string,
    transaction?: Transaction,
  ): Promise<DeleteListingImageResponse> {
    const ownsTransaction = !transaction;
    const activeTransaction =
      transaction ?? (await this.sequelize.transaction());
    let committed = false;
    let storageDeleted = false;
    const operation = "listing-images.delete";

    logger.info(
      { operation, listingId, imageId },
      "Starting listing image deletion",
    );

    try {
      const image = await this.listingImagesRepository.getListingImage(
        listingId,
        imageId,
        activeTransaction,
      );

      if (!image) {
        logger.warn(
          { operation, listingId, imageId },
          "Listing image not found",
        );
        throw new ListingImageNotFoundError();
      }

      if (image.objectKey !== objectKey) {
        logger.warn(
          { operation, listingId, imageId },
          "Supplied object key does not match the listing image record",
        );
        throw new ListingImageStorageMismatchError(
          "The supplied object key does not match the listing image record.",
        );
      }

      const objectExists = await this.objectStorage.exists(image.objectKey);

      if (!objectExists) {
        logger.warn(
          { operation, listingId, imageId },
          "Listing image record exists but its stored object is missing",
        );
        throw new ListingImageStorageMismatchError(
          "The listing image record exists, but its stored object does not.",
        );
      }

      // The object is removed before the metadata commit so a storage failure
      // leaves the database row intact. A later commit failure can still leave
      // metadata pointing at a missing object; see the subdomain README.
      try {
        await this.objectStorage.delete(image.objectKey);
        storageDeleted = true;
      } catch (error) {
        logger.error(
          { err: error, operation, listingId, imageId },
          "Failed to delete listing image object from storage",
        );
        throw new ListingImageDeletionError(error);
      }

      const deletedRows = await this.listingImagesRepository.deleteImage(
        listingId,
        imageId,
        activeTransaction,
      );

      if (deletedRows === 0) {
        logger.error(
          { operation, listingId, imageId },
          "Listing image record disappeared after it was verified",
        );
        throw new ListingImageDeletionError(
          new Error(
            "The listing image record disappeared after it was verified.",
          ),
        );
      }

      await this.listingImagesRepository.compactDisplayOrdersAfter(
        listingId,
        image.displayOrder,
        activeTransaction,
      );

      if (ownsTransaction) {
        await activeTransaction.commit();
        committed = true;
      }

      logger.info(
        { operation, listingId, imageId },
        "Listing image deleted",
      );

      return { deleted: true };
    } catch (error) {
      if (ownsTransaction && !committed) {
        await activeTransaction.rollback().catch(() => undefined);
      }

      if (error instanceof ApplicationError) {
        throw error;
      }

      if (storageDeleted) {
        logger.error(
          { err: error, operation, listingId, imageId },
          "Listing image object was deleted but the database record could not be deleted",
        );
        throw new ListingImageDeletionError(
          error,
          "The image object was deleted from storage, but its database record could not be deleted.",
        );
      }

      logger.error(
        { err: error, operation, listingId, imageId },
        "Failed to delete listing image",
      );
      throw new ListingImageDeletionError(error);
    }
  }
}
