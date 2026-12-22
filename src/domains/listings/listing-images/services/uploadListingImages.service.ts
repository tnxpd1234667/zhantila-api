import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import {
  removeTemporaryFiles,
  verifyImageFiles,
  type VerifiedImageFile,
} from "../../../../Infrastructure/file-upload";
import type {
  ObjectStorage,
  UploadObjectInput,
} from "../../../../Infrastructure/object-storage";
import type { ListingImages } from "../../../../Infrastructure/postgres-sequelize/models/ListingImages";
import { ApplicationError } from "../../../../cross-cutting/error_handling/application-error";
import logger from "../../../../cross-cutting/logging/application-logging/logger";
import {
  ListingImagePersistenceError,
  ListingImageUploadError,
  ListingImageValidationError,
} from "../errors/listing.errors";
import type { UploadListingImagesRepository } from "../repositories/uploadListingImages.repository";
import type { ListingImagesResponse } from "../response-schemas/listingImages.schema";
import {
  LISTING_IMAGES_MAX_FILES_PER_UPLOAD,
  type NewListingImageRow,
  type PreparedListingImageUpload,
} from "../types/listingImages.type";
import { toListingImageResponse } from "./listingImage.mapper";

export class UploadListingImagesService {
  constructor(
    private readonly listingImagesRepository: UploadListingImagesRepository,
    private readonly objectStorage: ObjectStorage,
    private readonly sequelize: Sequelize,
  ) {}

  async uploadListingImages(
    listingId: string,
    files: Express.Multer.File[],
    displayOrder?: number,
    transaction?: Transaction,
  ): Promise<ListingImagesResponse> {
    const uploadedKeys: string[] = [];

    logger.info(
      {
        operation: "listing-images.upload",
        listingId,
        fileCount: files.length,
        requestedDisplayOrder: displayOrder ?? null,
      },
      "Starting listing image upload",
    );

    try {
      this.validateUpload(files, displayOrder);

      const verifiedFiles = await verifyImageFiles(files);
      const prepared = this.prepareUploads(listingId, verifiedFiles);

      await this.uploadPreparedImages(prepared, uploadedKeys);

      // TODO(listings-integration):
      // Before uploading images, the future Listings service must verify
      // that listing_id exists. Listings integration is intentionally
      // outside the scope of this implementation.

      const created = await this.persistImages(
        listingId,
        prepared,
        displayOrder,
        transaction,
      );

      logger.info(
        {
          operation: "listing-images.upload",
          listingId,
          uploadedCount: created.length,
        },
        "Listing images uploaded",
      );

      return created.map((image) =>
        toListingImageResponse(image, this.objectStorage),
      );
    } catch (error) {
      // PostgreSQL and object storage do not share a transaction. Anything
      // already uploaded for this request is removed before rethrowing.
      await this.deleteObjects(uploadedKeys);

      if (error instanceof ApplicationError) {
        if (error.statusCode >= 500) {
          logger.error(
            { err: error, operation: "listing-images.upload", listingId },
            "Listing image upload failed",
          );
        } else {
          logger.warn(
            { err: error, operation: "listing-images.upload", listingId },
            "Listing image upload rejected",
          );
        }

        throw error;
      }

      logger.error(
        { err: error, operation: "listing-images.upload", listingId },
        "Listing image upload failed",
      );
      throw new ListingImageUploadError(error);
    } finally {
      await removeTemporaryFiles(files);
    }
  }

  private validateUpload(
    files: Express.Multer.File[],
    displayOrder?: number,
  ): void {
    if (files.length === 0) {
      throw new ListingImageValidationError(
        "At least one image must be uploaded.",
      );
    }

    if (files.length > LISTING_IMAGES_MAX_FILES_PER_UPLOAD) {
      throw new ListingImageValidationError(
        `At most ${LISTING_IMAGES_MAX_FILES_PER_UPLOAD} images may be uploaded per request.`,
      );
    }

    if (
      displayOrder !== undefined &&
      (!Number.isInteger(displayOrder) || displayOrder < 0)
    ) {
      throw new ListingImageValidationError(
        "display_order must be a non-negative integer.",
      );
    }
  }

  private prepareUploads(
    listingId: string,
    files: VerifiedImageFile[],
  ): PreparedListingImageUpload[] {
    return files.map((file) => {
      const imageId = randomUUID();

      return {
        id: imageId,
        objectKey: `listings/${listingId}/${imageId}.${file.extension}`,
        contentType: file.contentType,
        sizeBytes: file.sizeBytes,
        temporaryPath: file.path,
      };
    });
  }

  private async uploadPreparedImages(
    prepared: PreparedListingImageUpload[],
    uploadedKeys: string[],
  ): Promise<void> {
    try {
      for (const image of prepared) {
        const input: UploadObjectInput = {
          key: image.objectKey,
          body: createReadStream(image.temporaryPath),
          contentType: image.contentType,
          sizeBytes: image.sizeBytes,
        };

        await this.objectStorage.upload(input);
        uploadedKeys.push(image.objectKey);
      }
    } catch (error) {
      throw new ListingImageUploadError(error);
    }
  }

  private async persistImages(
    listingId: string,
    prepared: PreparedListingImageUpload[],
    requestedDisplayOrder: number | undefined,
    externalTransaction?: Transaction,
  ): Promise<ListingImages[]> {
    // A caller-supplied transaction belongs to the caller. This service only
    // creates and finishes its own transaction when none was supplied.
    const ownsTransaction = !externalTransaction;
    const activeTransaction =
      externalTransaction ?? (await this.sequelize.transaction());
    let committed = false;

    try {
      const startDisplayOrder = await this.resolveStartDisplayOrder(
        listingId,
        prepared.length,
        requestedDisplayOrder,
        activeTransaction,
      );
      const createdAt = new Date();
      const rows = prepared.map<NewListingImageRow>((image, index) => ({
        id: image.id,
        listingId,
        objectKey: image.objectKey,
        displayOrder: startDisplayOrder + index,
        createdAt,
      }));

      const created = await this.listingImagesRepository.createImages(
        rows,
        activeTransaction,
      );

      if (ownsTransaction) {
        await activeTransaction.commit();
        committed = true;
      }

      return created;
    } catch (error) {
      if (ownsTransaction && !committed) {
        await activeTransaction.rollback().catch(() => undefined);
      }

      if (error instanceof ApplicationError) {
        throw error;
      }

      throw new ListingImagePersistenceError(error);
    }
  }

  private async resolveStartDisplayOrder(
    listingId: string,
    batchSize: number,
    requestedDisplayOrder: number | undefined,
    transaction: Transaction,
  ): Promise<number> {
    // No row lock is taken here. Concurrent uploads to the same listing can
    // therefore choose the same display order; see the subdomain README.
    if (requestedDisplayOrder === undefined) {
      const maximum =
        await this.listingImagesRepository.getMaxDisplayOrder(
          listingId,
          transaction,
        );

      return maximum + 1;
    }

    await this.listingImagesRepository.shiftDisplayOrders(
      listingId,
      requestedDisplayOrder,
      batchSize,
      transaction,
    );

    return requestedDisplayOrder;
  }

  private async deleteObjects(keys: string[]): Promise<void> {
    if (keys.length === 0) {
      return;
    }

    const results = await Promise.allSettled(
      keys.map((key) => this.objectStorage.delete(key)),
    );
    const failedCount = results.filter(
      (result) => result.status === "rejected",
    ).length;

    if (failedCount > 0) {
      logger.warn(
        {
          operation: "listing-images.upload.compensation",
          objectKeys: keys,
          failedCount,
        },
        "Some uploaded objects could not be removed during compensation",
      );
    }
  }
}
