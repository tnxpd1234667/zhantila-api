import type { Transaction } from "sequelize";
import type { ObjectStorage } from "../../../../Infrastructure/object-storage";
import { ApplicationError } from "../../../../cross-cutting/error_handling/application-error";
import logger from "../../../../cross-cutting/logging/application-logging/logger";
import {
  ListingImageNotFoundError,
  ListingImageReadError,
} from "../errors/listing.errors";
import type { GetListingImagesRepository } from "../repositories/getListingImages.repository";
import type { ListingImagesResponse } from "../response-schemas/listingImages.schema";
import type { ListingImageResponse } from "../response-schemas/listingImages.schema";
import { toListingImageResponse } from "./listingImage.mapper";

export class GetListingImagesService {
  constructor(
    private readonly listingImagesRepository: GetListingImagesRepository,
    private readonly objectStorage: ObjectStorage,
  ) {}

  async getOneListingImage(
    listingId: string,
    transaction?: Transaction,
  ): Promise<ListingImageResponse> {
    try {
      const image =
        await this.listingImagesRepository.getFirstImageByDisplayOrder(
          listingId,
          transaction,
        );

      if (!image) {
        logger.warn(
          { operation: "listing-images.get-one", listingId },
          "Listing image not found",
        );
        throw new ListingImageNotFoundError();
      }

      return toListingImageResponse(image, this.objectStorage);
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      logger.error(
        { err: error, operation: "listing-images.get-one", listingId },
        "Failed to read listing image",
      );
      throw new ListingImageReadError(error);
    }
  }

  async getAllListingImages(
    listingId: string,
    transaction?: Transaction,
  ): Promise<ListingImagesResponse> {
    try {
      const images =
        await this.listingImagesRepository.getImagesByListingId(
          listingId,
          transaction,
        );

      return images.map((image) =>
        toListingImageResponse(image, this.objectStorage),
      );
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      logger.error(
        {
          err: error,
          operation: "listing-images.get-all",
          listingId,
        },
        "Failed to read listing images",
      );
      throw new ListingImageReadError(error);
    }
  }

  async getListingImagesByIds(
    listingIds: string[],
    transaction?: Transaction,
  ): Promise<ListingImagesResponse> {
    if (listingIds.length === 0) {
      return [];
    }

    try {
      const images =
        await this.listingImagesRepository.getImagesByListingIds(
          listingIds,
          transaction,
        );

      return images.map((image) =>
        toListingImageResponse(image, this.objectStorage),
      );
    } catch (error) {
      if (error instanceof ApplicationError) {
        throw error;
      }

      logger.error(
        {
          err: error,
          operation: "listing-images.get-by-ids",
          listingCount: listingIds.length,
        },
        "Failed to read listing images by ids",
      );
      throw new ListingImageReadError(error);
    }
  }
}
