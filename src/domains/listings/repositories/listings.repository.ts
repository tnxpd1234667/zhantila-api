import { Op, type Transaction, type WhereOptions } from "sequelize";
import { Categories } from "../../../Infrastructure/postgres-sequelize/models/Categories";
import { ListingImages } from "../../../Infrastructure/postgres-sequelize/models/ListingImages";
import {
  Listings,
  type ListingStatus,
  type ListingType,
} from "../../../Infrastructure/postgres-sequelize/models/Listings";
import { Products } from "../../../Infrastructure/postgres-sequelize/models/Products";
import { ProductWholesaleTiers } from "../../../Infrastructure/postgres-sequelize/models/ProductWholesaleTiers";
import { Shops } from "../../../Infrastructure/postgres-sequelize/models/Shops";

export interface ListingListFilter {
  page: number;
  limit: number;
  order: "asc" | "desc";
  shopId?: string;
  categoryId?: string;
  listingType?: ListingType;
  listingStatus?: ListingStatus;
  search?: string;
  /** When true, only `published` non-deleted listings from open/active shops are returned. */
  publicOnly: boolean;
}

export interface CreateListingDbInput {
  shopId: string;
  categoryId: string | null;
  displayName: string;
  description: string | null;
  tags: string[] | null;
  listingType: "product";
  listingStatus: ListingStatus;
  isResellerProgramActive: boolean;
  publishedAt: Date | null;
  product: {
    unitPrice: string;
    stockQuantity: number;
    bulkOnly: boolean;
    minOrderQuantity: number;
    wholesaleTiers?: Array<{ minQuantity: number; unitPrice: string }>;
  };
}

export interface UpdateListingDbInput {
  categoryId?: string | null;
  displayName?: string;
  description?: string | null;
  tags?: string[] | null;
  listingStatus?: ListingStatus;
  publishedAt?: Date | null;
  isResellerProgramActive?: boolean;
  product?: {
    unitPrice?: string;
    stockQuantity?: number;
    bulkOnly?: boolean;
    minOrderQuantity?: number;
    wholesaleTiers?: Array<{ minQuantity: number; unitPrice: string }>;
  };
}

const listingIncludes = [
  {
    model: Shops,
    as: "shop",
    attributes: ["id", "displayName", "status", "ownerId", "isClosed", "deletedAt"],
    required: true,
  },
  {
    model: Categories,
    as: "category",
    attributes: ["id", "name"],
    required: false,
  },
  {
    model: Products,
    as: "product",
    required: false,
    include: [
      {
        model: ProductWholesaleTiers,
        as: "wholesaleTiers",
        required: false,
      },
    ],
  },
];

export class ListingsRepository {
  async findAll(
    filter: ListingListFilter,
    transaction?: Transaction,
  ): Promise<{ rows: Listings[]; total: number }> {
    const where: WhereOptions = {
      deletedAt: { [Op.is]: null },
    };

    if (filter.publicOnly) {
      where.listingStatus = "published";
    } else if (filter.listingStatus) {
      where.listingStatus = filter.listingStatus;
    }

    if (filter.shopId) where.shopId = filter.shopId;
    if (filter.categoryId) where.categoryId = filter.categoryId;
    if (filter.listingType) where.listingType = filter.listingType;

    if (filter.search) {
      where.displayName = { [Op.iLike]: `%${filter.search}%` };
    }

    const offset = (filter.page - 1) * filter.limit;

    const { rows, count } = await Listings.findAndCountAll({
      where,
      include: [
        {
          model: Shops,
          as: "shop",
          attributes: ["id", "displayName", "status", "ownerId", "isClosed", "deletedAt"],
          required: true,
          ...(filter.publicOnly
            ? { where: { deletedAt: { [Op.is]: null } } }
            : {}),
        },
        ...listingIncludes.slice(1),
      ],
      distinct: true,
      limit: filter.limit,
      offset,
      order: [
        ["createdAt", filter.order.toUpperCase()],
        ["id", filter.order.toUpperCase()],
      ],
      transaction,
    });

    return { rows, total: count };
  }

  async findById(
    listingId: string,
    transaction?: Transaction,
  ): Promise<Listings | null> {
    return Listings.findOne({
      where: { id: listingId, deletedAt: { [Op.is]: null } },
      include: listingIncludes,
      transaction,
    });
  }

  async findByIds(
    listingIds: string[],
    transaction?: Transaction,
  ): Promise<Listings[]> {
    if (listingIds.length === 0) return [];
    return Listings.findAll({
      where: { id: { [Op.in]: listingIds }, deletedAt: { [Op.is]: null } },
      include: listingIncludes,
      transaction,
    });
  }

  async findImageById(
    listingId: string,
    imageId: string,
    transaction?: Transaction,
  ): Promise<ListingImages | null> {
    return ListingImages.findOne({
      where: { id: imageId, listingId },
      transaction,
    });
  }

  async createProductListing(
    input: CreateListingDbInput,
    transaction: Transaction,
  ): Promise<Listings> {
    const listing = await Listings.create(
      {
        shopId: input.shopId,
        categoryId: input.categoryId,
        displayName: input.displayName,
        description: input.description,
        tags: input.tags,
        listingType: input.listingType,
        listingStatus: input.listingStatus,
        isResellerProgramActive: input.isResellerProgramActive,
        publishedAt: input.publishedAt,
      },
      { transaction },
    );

    await Products.create(
      {
        listingId: listing.id,
        unitPrice: input.product.unitPrice,
        stockQuantity: input.product.stockQuantity,
        bulkOnly: input.product.bulkOnly,
        minOrderQuantity: input.product.minOrderQuantity,
      },
      { transaction },
    );

    if (input.product.wholesaleTiers?.length) {
      await ProductWholesaleTiers.bulkCreate(
        input.product.wholesaleTiers.map((tier) => ({
          productListingId: listing.id,
          minQuantity: tier.minQuantity,
          unitPrice: tier.unitPrice,
        })),
        { transaction },
      );
    }

    const hydrated = await this.findById(listing.id, transaction);
    if (!hydrated) {
      throw new Error("Created listing could not be reloaded.");
    }
    return hydrated;
  }

  async updateListing(
    listingId: string,
    input: UpdateListingDbInput,
    transaction: Transaction,
  ): Promise<Listings | null> {
    const patch: Record<string, unknown> = {};
    if (input.categoryId !== undefined) patch.categoryId = input.categoryId;
    if (input.displayName !== undefined) patch.displayName = input.displayName;
    if (input.description !== undefined) patch.description = input.description;
    if (input.tags !== undefined) patch.tags = input.tags;
    if (input.listingStatus !== undefined) patch.listingStatus = input.listingStatus;
    if (input.publishedAt !== undefined) patch.publishedAt = input.publishedAt;
    if (input.isResellerProgramActive !== undefined) {
      patch.isResellerProgramActive = input.isResellerProgramActive;
    }

    if (Object.keys(patch).length > 0) {
      const [affected] = await Listings.update(patch, {
        where: { id: listingId, deletedAt: { [Op.is]: null } },
        transaction,
      });
      if (affected === 0) return null;
    }

    if (input.product) {
      const prodPatch: Record<string, unknown> = {};
      if (input.product.unitPrice !== undefined) prodPatch.unitPrice = input.product.unitPrice;
      if (input.product.stockQuantity !== undefined) {
        prodPatch.stockQuantity = input.product.stockQuantity;
      }
      if (input.product.bulkOnly !== undefined) prodPatch.bulkOnly = input.product.bulkOnly;
      if (input.product.minOrderQuantity !== undefined) {
        prodPatch.minOrderQuantity = input.product.minOrderQuantity;
      }

      if (Object.keys(prodPatch).length > 0) {
        await Products.update(prodPatch, {
          where: { listingId },
          transaction,
        });
      }

      if (input.product.wholesaleTiers !== undefined) {
        await ProductWholesaleTiers.destroy({
          where: { productListingId: listingId },
          transaction,
        });
        if (input.product.wholesaleTiers.length > 0) {
          await ProductWholesaleTiers.bulkCreate(
            input.product.wholesaleTiers.map((tier) => ({
              productListingId: listingId,
              minQuantity: tier.minQuantity,
              unitPrice: tier.unitPrice,
            })),
            { transaction },
          );
        }
      }
    }

    return this.findById(listingId, transaction);
  }

  async softDeleteListing(
    listingId: string,
    transaction: Transaction,
  ): Promise<boolean> {
    const [affected] = await Listings.update(
      { deletedAt: new Date() },
      {
        where: { id: listingId, deletedAt: { [Op.is]: null } },
        transaction,
      },
    );
    return affected > 0;
  }
}
