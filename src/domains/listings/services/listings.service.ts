import type { Sequelize } from "sequelize-typescript";
import type { GetPermissionService } from "../../../cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { Listings, ListingStatus } from "../../../Infrastructure/postgres-sequelize/models/Listings";
import { Shops } from "../../../Infrastructure/postgres-sequelize/models/Shops";
import { ForbiddenError, UnauthorizedError } from "../../users/errors/user.errors";
import {
  InvalidListingTransitionError,
  ListingCreationError,
  ListingDeletionError,
  ListingNotFoundError,
  ListingReadError,
  ListingUpdateError,
} from "../errors/listing.errors";
import { ListingImageNotFoundError } from "../listing-images/errors/listing.errors";
import type { ListingImageResponse } from "../listing-images/response-schemas/listingImages.schema";
import type { ListingImagesService } from "../listing-images/services/listingImages.service";
import logger from "../../../cross-cutting/logging/application-logging/logger";
import type { ListingsRepository } from "../repositories/listings.repository";
import type {
  CreateProductListingInput,
  GetAllListingsQuery,
  UpdateListingInput,
} from "../request-schemas/listings.schema";
import type { ListingDto } from "../response-schemas/listings.schema";

/**
 * Allowed seller/platform listing lifecycle transitions.
 */
const ALLOWED_TRANSITIONS: Record<string, readonly ListingStatus[]> = {
  none: ["draft", "pending_review", "published"],
  draft: ["draft", "pending_review", "published", "archived"],
  pending_review: ["pending_review", "published", "rejected", "archived"],
  published: ["published", "draft", "archived", "suspended"],
  rejected: ["rejected", "draft", "pending_review", "archived"],
  archived: ["archived", "draft", "published"],
  suspended: ["suspended", "archived"],
};

function canTransition(from: ListingStatus | null, to: ListingStatus): boolean {
  const allowed = ALLOWED_TRANSITIONS[from ?? "none"] ?? [];
  return allowed.includes(to);
}

function toListingDto(
  row: Listings,
  images: ListingImageResponse[],
): ListingDto {
  const shop = row.shop!;
  const sortedTiers = [...(row.product?.wholesaleTiers ?? [])].sort(
    (a, b) => a.minQuantity - b.minQuantity,
  );

  return {
    id: row.id,
    display_name: row.displayName,
    description: row.description ?? null,
    tags: row.tags ?? null,
    listing_type: row.listingType,
    listing_status: row.listingStatus,
    is_reseller_program_active: row.isResellerProgramActive,
    shop: {
      id: shop.id,
      display_name: shop.displayName,
      status: shop.status,
    },
    category: row.category
      ? { id: row.category.id, name: row.category.name }
      : null,
    product: row.product
      ? {
          unit_price: String(row.product.unitPrice),
          stock_quantity: row.product.stockQuantity,
          bulk_only: row.product.bulkOnly,
          min_order_quantity: row.product.minOrderQuantity,
          wholesale_tiers: sortedTiers.map((t) => ({
            id: t.id,
            min_quantity: t.minQuantity,
            unit_price: String(t.unitPrice),
          })),
        }
      : null,
    images: images.map((img) => ({
      id: img.id,
      listing_id: img.listing_id,
      image_url: img.image_url,
      display_order: img.display_order,
      created_at: img.created_at,
    })),
    published_at: row.publishedAt,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

export class ListingsService {
  constructor(
    private readonly repository: ListingsRepository,
    private readonly listingImagesService: ListingImagesService,
    private readonly getPermissionService: GetPermissionService,
    private readonly sequelize: Sequelize,
  ) {}

  async getAllListings(
    query: GetAllListingsQuery,
    actorUserId?: string,
  ): Promise<{
    data: ListingDto[];
    meta: { page: number; limit: number; total: number };
  }> {
    try {
      let publicOnly = true;
      if (actorUserId) {
        const requestsNonPublic =
          query.listing_status !== undefined && query.listing_status !== "published";
        const isShopQuery = Boolean(query.shop_id);

        if (isShopQuery && query.shop_id) {
          const shop = await Shops.findByPk(query.shop_id);
          if (shop && !shop.deletedAt && shop.ownerId === actorUserId) {
            publicOnly = false;
          } else {
            const canReadAll = await this.getPermissionService.getPermission(
              actorUserId,
              "listing.read_all",
            );
            if (canReadAll) publicOnly = false;
          }
        } else if (requestsNonPublic) {
          const canReadAll = await this.getPermissionService.getPermission(
            actorUserId,
            "listing.read_all",
          );
          if (canReadAll) publicOnly = false;
        }
      }

      const { rows, total } = await this.repository.findAll({
        page: query.page,
        limit: query.limit,
        order: query.order,
        shopId: query.shop_id,
        categoryId: query.category_id,
        listingType: query.listing_type,
        listingStatus: query.listing_status,
        search: query.search,
        publicOnly,
      });

      const listingIds = rows.map((r) => r.id);
      const allImages =
        listingIds.length > 0
          ? await this.listingImagesService.getListingImagesByIds(listingIds)
          : [];

      const imagesByListing = new Map<string, ListingImageResponse[]>();
      for (const img of allImages) {
        const bucket = imagesByListing.get(img.listing_id) ?? [];
        bucket.push(img);
        imagesByListing.set(img.listing_id, bucket);
      }

      return {
        data: rows.map((row) =>
          toListingDto(row, imagesByListing.get(row.id) ?? []),
        ),
        meta: { page: query.page, limit: query.limit, total },
      };
    } catch (error) {
      if (error instanceof ApplicationError) throw error;
      throw new ListingReadError(error);
    }
  }

  async getOneListing(
    listingId: string,
    actorUserId?: string,
  ): Promise<ListingDto> {
    try {
      const row = await this.repository.findById(listingId);
      if (!row || !row.shop) {
        throw new ListingNotFoundError();
      }

      if (row.listingStatus !== "published") {
        if (!actorUserId) {
          throw new ListingNotFoundError();
        }
        const isOwner = row.shop.ownerId === actorUserId;
        if (!isOwner) {
          const canReadAll = await this.getPermissionService.getPermission(
            actorUserId,
            "listing.read_one",
          );
          if (!canReadAll) {
            throw new ListingNotFoundError();
          }
        }
      }

      const images = await this.listingImagesService.getAllListingImages(row.id);
      return toListingDto(row, images);
    } catch (error) {
      if (error instanceof ApplicationError) throw error;
      throw new ListingReadError(error);
    }
  }

  async createProductListing(
    actorUserId: string,
    input: CreateProductListingInput,
  ): Promise<ListingDto> {
    if (!actorUserId) throw new UnauthorizedError();

    const shop = await Shops.findByPk(input.shop_id);
    if (!shop || shop.deletedAt) {
      throw new ApplicationError("Shop not found.", {
        statusCode: 404,
        code: "SHOP_NOT_FOUND",
      });
    }

    const isOwner = shop.ownerId === actorUserId;
    const hasCreate = await this.getPermissionService.getPermission(
      actorUserId,
      "listing.create",
    );
    if (!isOwner && !hasCreate) {
      throw new ForbiddenError("You do not have permission to create listings for this shop.");
    }

    const tx = await this.sequelize.transaction();
    try {
      const created = await this.repository.createProductListing(
        {
          shopId: input.shop_id,
          categoryId: input.category_id ?? null,
          displayName: input.display_name,
          description: input.description ?? null,
          tags: input.tags ?? null,
          listingType: "product",
          listingStatus: input.listing_status,
          isResellerProgramActive: input.is_reseller_program_active,
          publishedAt: input.listing_status === "published" ? new Date() : null,
          product: {
            unitPrice: input.product.unit_price,
            stockQuantity: input.product.stock_quantity,
            bulkOnly: input.product.bulk_only,
            minOrderQuantity: input.product.min_order_quantity,
            wholesaleTiers: input.product.wholesale_tiers?.map((t) => ({
              minQuantity: t.min_quantity,
              unitPrice: t.unit_price,
            })),
          },
        },
        tx,
      );
      await tx.commit();
      return toListingDto(created, []);
    } catch (error) {
      await tx.rollback();
      if (error instanceof ApplicationError) throw error;
      throw new ListingCreationError(error);
    }
  }

  async updateListing(
    actorUserId: string,
    listingId: string,
    input: UpdateListingInput,
  ): Promise<ListingDto> {
    if (!actorUserId) throw new UnauthorizedError();

    const existing = await this.repository.findById(listingId);
    if (!existing || !existing.shop) {
      throw new ListingNotFoundError();
    }

    const isOwner = existing.shop.ownerId === actorUserId;
    const perm = isOwner ? "listing.update_self_shop" : "listing.update";
    const allowed = await this.getPermissionService.getPermission(actorUserId, perm);
    if (!allowed) {
      throw new ForbiddenError("You do not have permission to update this listing.");
    }

    let publishedAt: Date | null | undefined = undefined;
    if (input.listing_status !== undefined) {
      if (!canTransition(existing.listingStatus, input.listing_status)) {
        throw new InvalidListingTransitionError(
          existing.listingStatus,
          input.listing_status,
        );
      }
      if (
        input.listing_status === "published" &&
        existing.listingStatus !== "published"
      ) {
        publishedAt = new Date();
      }
    }

    const tx = await this.sequelize.transaction();
    let committed = false;
    let updated: Listings | null = null;
    try {
      updated = await this.repository.updateListing(
        listingId,
        {
          ...(input.category_id !== undefined ? { categoryId: input.category_id } : {}),
          ...(input.display_name !== undefined ? { displayName: input.display_name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.tags !== undefined ? { tags: input.tags } : {}),
          ...(input.listing_status !== undefined ? { listingStatus: input.listing_status } : {}),
          ...(publishedAt !== undefined ? { publishedAt } : {}),
          ...(input.is_reseller_program_active !== undefined
            ? { isResellerProgramActive: input.is_reseller_program_active }
            : {}),
          ...(input.product
            ? {
                product: {
                  ...(input.product.unit_price !== undefined
                    ? { unitPrice: input.product.unit_price }
                    : {}),
                  ...(input.product.stock_quantity !== undefined
                    ? { stockQuantity: input.product.stock_quantity }
                    : {}),
                  ...(input.product.bulk_only !== undefined
                    ? { bulkOnly: input.product.bulk_only }
                    : {}),
                  ...(input.product.min_order_quantity !== undefined
                    ? { minOrderQuantity: input.product.min_order_quantity }
                    : {}),
                  ...(input.product.wholesale_tiers !== undefined
                    ? {
                        wholesaleTiers: input.product.wholesale_tiers.map((t) => ({
                          minQuantity: t.min_quantity,
                          unitPrice: t.unit_price,
                        })),
                      }
                    : {}),
                },
              }
            : {}),
        },
        tx,
      );
      if (!updated) throw new ListingNotFoundError();
      await tx.commit();
      committed = true;
    } catch (error) {
      if (!committed) {
        await tx.rollback();
      }
      if (error instanceof ApplicationError) throw error;
      throw new ListingUpdateError(error);
    }

    // Fetch images AFTER commit so a transient image read failure cannot roll back
    // or falsely report a failed listing update. Signal `images_unavailable: true`
    // so clients never mistake an empty hydration fallback for deleted images.
    let images: ListingImageResponse[] = [];
    let imagesUnavailable = false;
    try {
      images = await this.listingImagesService.getAllListingImages(listingId);
    } catch (imageErr) {
      imagesUnavailable = true;
      logger.warn(
        { err: imageErr, listingId },
        "Listing update committed, but post-commit image hydration failed.",
      );
    }
    const dto = toListingDto(updated, images);
    return imagesUnavailable ? { ...dto, images_unavailable: true } : dto;
  }

  async deleteListing(
    actorUserId: string,
    listingId: string,
  ): Promise<{ deleted: boolean }> {
    if (!actorUserId) throw new UnauthorizedError();

    const existing = await this.repository.findById(listingId);
    if (!existing || !existing.shop) {
      throw new ListingNotFoundError();
    }

    const isOwner = existing.shop.ownerId === actorUserId;
    const perm = isOwner ? "listing.delete_self_shop" : "listing.delete";
    const allowed = await this.getPermissionService.getPermission(actorUserId, perm);
    if (!allowed) {
      throw new ForbiddenError("You do not have permission to delete this listing.");
    }

    const tx = await this.sequelize.transaction();
    try {
      const deleted = await this.repository.softDeleteListing(listingId, tx);
      await tx.commit();
      return { deleted };
    } catch (error) {
      await tx.rollback();
      if (error instanceof ApplicationError) throw error;
      throw new ListingDeletionError(error);
    }
  }

  async uploadListingImages(
    actorUserId: string,
    listingId: string,
    files: Express.Multer.File[],
    displayOrder?: number,
  ): Promise<ListingImageResponse[]> {
    if (!actorUserId) throw new UnauthorizedError();

    const existing = await this.repository.findById(listingId);
    if (!existing || !existing.shop) {
      throw new ListingNotFoundError();
    }

    const isOwner = existing.shop.ownerId === actorUserId;
    const perm = isOwner ? "listing.update_self_shop" : "listing.update";
    const allowed = await this.getPermissionService.getPermission(actorUserId, perm);
    if (!allowed) {
      throw new ForbiddenError("You do not have permission to upload images for this listing.");
    }

    return this.listingImagesService.uploadListingImages(
      listingId,
      files,
      displayOrder,
    );
  }

  async deleteListingImage(
    actorUserId: string,
    listingId: string,
    imageId: string,
  ): Promise<{ deleted: boolean }> {
    if (!actorUserId) throw new UnauthorizedError();

    const existing = await this.repository.findById(listingId);
    if (!existing || !existing.shop) {
      throw new ListingNotFoundError();
    }

    const isOwner = existing.shop.ownerId === actorUserId;
    const perm = isOwner ? "listing.update_self_shop" : "listing.update";
    const allowed = await this.getPermissionService.getPermission(actorUserId, perm);
    if (!allowed) {
      throw new ForbiddenError("You do not have permission to delete images for this listing.");
    }

    const imageRow = await this.repository.findImageById(listingId, imageId);
    if (!imageRow) {
      throw new ListingImageNotFoundError();
    }

    return this.listingImagesService.deleteListingImage(
      listingId,
      imageId,
      imageRow.objectKey,
    );
  }
}
