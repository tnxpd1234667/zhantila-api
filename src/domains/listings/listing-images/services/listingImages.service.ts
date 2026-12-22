import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { ObjectStorage } from "../../../../Infrastructure/object-storage";
import type { DeleteListingImagesRepository } from "../repositories/deleteListingImages.repository";
import type { ExistsListingImagesRepository } from "../repositories/existsListingImages.repository";
import type { GetListingImagesRepository } from "../repositories/getListingImages.repository";
import type { UploadListingImagesRepository } from "../repositories/uploadListingImages.repository";
import type {
  DeleteListingImageResponse,
  ListingImagesResponse,
} from "../response-schemas/listingImages.schema";
import type { ListingImageResponse } from "../response-schemas/listingImages.schema";
import { DeleteListingImagesService } from "./deleteListingImages.service";
import { ExistsListingImageService } from "./existsListingImage.service";
import { GetListingImagesService } from "./getListingImages.service";
import { UploadListingImagesService } from "./uploadListingImages.service";

export class ListingImagesService {
  private readonly uploadService: UploadListingImagesService;
  private readonly getService: GetListingImagesService;
  private readonly deleteService: DeleteListingImagesService;
  private readonly existsService: ExistsListingImageService;

  constructor(
    uploadRepository: UploadListingImagesRepository,
    getRepository: GetListingImagesRepository,
    deleteRepository: DeleteListingImagesRepository,
    existsRepository: ExistsListingImagesRepository,
    objectStorage: ObjectStorage,
    sequelize: Sequelize,
  ) {
    this.uploadService = new UploadListingImagesService(
      uploadRepository,
      objectStorage,
      sequelize,
    );
    this.getService = new GetListingImagesService(
      getRepository,
      objectStorage,
    );
    this.deleteService = new DeleteListingImagesService(
      deleteRepository,
      objectStorage,
      sequelize,
    );
    this.existsService = new ExistsListingImageService(
      existsRepository,
      objectStorage,
    );
  }

  uploadListingImages(
    listingId: string,
    files: Express.Multer.File[],
    displayOrder?: number,
    transaction?: Transaction,
  ): Promise<ListingImagesResponse> {
    return this.uploadService.uploadListingImages(
      listingId,
      files,
      displayOrder,
      transaction,
    );
  }

  getOneListingImage(
    listingId: string,
    transaction?: Transaction,
  ): Promise<ListingImageResponse> {
    return this.getService.getOneListingImage(listingId, transaction);
  }

  getAllListingImages(
    listingId: string,
    transaction?: Transaction,
  ): Promise<ListingImagesResponse> {
    return this.getService.getAllListingImages(listingId, transaction);
  }

  getListingImagesByIds(
    listingIds: string[],
    transaction?: Transaction,
  ): Promise<ListingImagesResponse> {
    return this.getService.getListingImagesByIds(
      listingIds,
      transaction,
    );
  }

  deleteListingImage(
    listingId: string,
    imageId: string,
    objectKey: string,
    transaction?: Transaction,
  ): Promise<DeleteListingImageResponse> {
    return this.deleteService.deleteListingImage(
      listingId,
      imageId,
      objectKey,
      transaction,
    );
  }

  existsListingImage(
    imageId: string,
    objectKey: string,
    transaction?: Transaction,
  ): Promise<boolean> {
    return this.existsService.existsListingImage(
      imageId,
      objectKey,
      transaction,
    );
  }
}
