import "reflect-metadata";
import type { Sequelize } from "sequelize-typescript";
import {
  Categories,
  ListingCommentLikes,
  ListingComments,
  ListingImages,
  ListingLikes,
  ListingLocations,
  ListingReviews,
  ListingShares,
  Listings,
  ListingViews,
  ListingWishlists,
  Locations,
  ProductWholesaleTiers,
  Products,
  Services,
  Shops,
  Skills,
  Users,
} from "../../models";
import type { ListingType } from "../../models";
import {
  createTestSequelize,
  ensureTestDatabase,
  runTestMigrations,
} from "./TestDatabase";

jest.setTimeout(120000);

const SequelizeLibrary = require("sequelize") as unknown;

const migration = require("../../migrations/20261201000000-create-listings-schema") as {
  up: (queryInterface: unknown, sequelize: unknown) => Promise<void>;
  down: (queryInterface: unknown, sequelize: unknown) => Promise<void>;
};

const alterationMigration = require("../../migrations/20261202000000-adjust-listings-foreign-keys-and-comment-timestamp") as {
  up: (queryInterface: unknown, sequelize: unknown) => Promise<void>;
  down: (queryInterface: unknown, sequelize: unknown) => Promise<void>;
};

const locationRestrictionMigration = require("../../migrations/20261202010000-restrict-listing-locations-location-deletion") as {
  up: (queryInterface: unknown, sequelize: unknown) => Promise<void>;
  down: (queryInterface: unknown, sequelize: unknown) => Promise<void>;
};

const renameListingImagesColumnMigration = require("../../migrations/20261202020000-rename-listing-images-image-url-to-object-key") as {
  up: (queryInterface: unknown, sequelize: unknown) => Promise<void>;
  down: (queryInterface: unknown, sequelize: unknown) => Promise<void>;
};

const categoriesConstraintMigration = require("../../migrations/20261202030000-update-categories-public-shop-check") as {
  up: (queryInterface: unknown, sequelize: unknown) => Promise<void>;
  down: (queryInterface: unknown, sequelize: unknown) => Promise<void>;
};

const listingTables = [
  "categories",
  "listings",
  "services",
  "skills",
  "products",
  "product_wholesale_tiers",
  "listing_images",
  "listing_locations",
  "listing_views",
  "listing_comments",
  "listing_likes",
  "listing_wishlists",
  "listing_comment_likes",
  "listing_reviews",
  "listing_shares",
];

let sequelize: Sequelize | null = null;

function db(): Sequelize {
  if (!sequelize) {
    throw new Error("The test Sequelize connection is not initialized.");
  }

  return sequelize;
}

async function tableExists(table: string): Promise<boolean> {
  const [rows] = await db().query(
    `SELECT 1
       FROM information_schema.tables
      WHERE table_schema = 'public' AND table_name = :table`,
    { replacements: { table } },
  );

  return (rows as unknown[]).length > 0;
}

async function resetData(): Promise<void> {
  await db().query(
    "TRUNCATE TABLE users, locations, shops RESTART IDENTITY CASCADE",
  );
}

async function createLocation(name = "Test Country"): Promise<Locations> {
  return Locations.create({
    name,
    type: "country",
    countryCode: "ET",
  });
}

async function createUser(
  locationId: string,
  label: string,
): Promise<Users> {
  return Users.create({
    keycloakSubject: `keycloak-${label}`,
    email: `${label}@example.com`,
    displayName: label,
    locationId,
  });
}

async function createShop(ownerId: string): Promise<Shops> {
  return Shops.create({
    displayName: "Test Shop",
    status: "unverified",
    ownerId,
  });
}

async function createPrivateCategory(
  shopId: string,
  createdBy: string,
): Promise<Categories> {
  return Categories.create({
    name: "Private Category",
    isPublic: false,
    shopId,
    createdBy,
  });
}

async function createListing(
  shopId: string,
  categoryId: string | null,
  listingType: ListingType = "product",
): Promise<Listings> {
  return Listings.create({
    displayName: "Test Listing",
    listingType,
    shopId,
    categoryId,
  });
}

async function createBase() {
  const location = await createLocation();
  const owner = await createUser(location.id, "owner");
  const shop = await createShop(owner.id);
  const category = await createPrivateCategory(shop.id, owner.id);
  const listing = await createListing(shop.id, category.id);

  return { location, owner, shop, category, listing };
}

const describeDatabase = process.env.DB_TEST_NAME ? describe : describe.skip;

describeDatabase("Listings database", () => {
  beforeAll(async () => {
    await ensureTestDatabase();
    runTestMigrations();
    sequelize = createTestSequelize();
    await sequelize.authenticate();
  });

  afterAll(async () => {
    if (sequelize) {
      await sequelize.close();
    }
  });

  describe("schema", () => {
    it("creates all 15 listings tables", async () => {
      for (const table of listingTables) {
        await expect(tableExists(table)).resolves.toBe(true);
      }
    });

    it("creates the required partial indexes", async () => {
      const [rows] = await db().query(
        `SELECT indexname, indexdef
           FROM pg_indexes
          WHERE schemaname = 'public'
            AND indexname IN (
              'categories_is_public_created_at',
              'categories_shop_id_created_at',
              'listings_shop_id_created_at',
              'listings_listing_status_created_at',
              'listings_category_id_created_at',
              'listing_comments_parent_comment_id_created_at',
              'listing_comments_user_id_created_at',
              'listing_comments_listing_id_created_at'
            )`,
      );

      const indexes = rows as Array<{ indexname: string; indexdef: string }>;

      expect(indexes).toHaveLength(8);
      for (const index of indexes) {
        expect(index.indexdef).toContain("WHERE (deleted_at IS NULL)");
      }
    });

    it("creates check constraints and the selected foreign-key policies", async () => {
      const [rows] = await db().query(
        `SELECT conname, pg_get_constraintdef(oid) AS definition
           FROM pg_constraint
          WHERE conrelid::regclass::text IN (:tables)`,
        { replacements: { tables: listingTables } },
      );

      const constraints = new Map(
        (rows as Array<{ conname: string; definition: string }>).map((row) => [
          row.conname,
          row.definition,
        ]),
      );

      expect(constraints.get("categories_public_shop_check")).toMatch(
        /shop_id IS NULL.*is_public = false/i,
      );
      expect(constraints.get("listings_type_check")).toContain("product");
      expect(constraints.get("listings_status_check")).toContain("suspended");
      expect(constraints.get("products_unit_price_check")).toContain(
        "unit_price >=",
      );
      expect(constraints.get("listing_reviews_rating_check")).toContain(
        "rating >= 1",
      );
      expect(constraints.get("listing_reviews_rating_check")).toContain(
        "rating <= 5",
      );

      expect(constraints.get("listings_shop_id_fkey")).toContain(
        "ON DELETE RESTRICT",
      );
      expect(constraints.get("listings_category_id_fkey")).toContain(
        "ON DELETE SET NULL",
      );
      expect(
        constraints.get("product_wholesale_tiers_product_listing_id_fkey"),
      ).toContain("REFERENCES products(listing_id)");
      expect(
        constraints.get("product_wholesale_tiers_product_listing_id_fkey"),
      ).toContain("ON DELETE CASCADE");
      expect(
        constraints.get("listing_comment_likes_listing_comment_id_fkey"),
      ).toContain("ON DELETE CASCADE");
      expect(constraints.get("listing_comment_likes_user_id_fkey")).toContain(
        "ON DELETE RESTRICT",
      );
      expect(constraints.get("listing_reviews_listing_id_fkey")).toContain(
        "ON DELETE CASCADE",
      );
      expect(constraints.get("listing_reviews_user_id_fkey")).toContain(
        "ON DELETE CASCADE",
      );
      expect(constraints.get("listing_comments_parent_comment_id_fkey")).toContain(
        "ON DELETE SET NULL",
      );
      expect(constraints.get("listing_comments_listing_id_fkey")).toContain(
        "ON DELETE CASCADE",
      );
      expect(constraints.get("listing_comments_user_id_fkey")).toContain(
        "ON DELETE RESTRICT",
      );
      expect(constraints.get("listing_likes_listing_id_fkey")).toContain(
        "ON DELETE CASCADE",
      );
      expect(constraints.get("listing_likes_user_id_fkey")).toContain(
        "ON DELETE CASCADE",
      );
      expect(constraints.get("listing_wishlists_listing_id_fkey")).toContain(
        "ON DELETE CASCADE",
      );
      expect(constraints.get("listing_wishlists_user_id_fkey")).toContain(
        "ON DELETE RESTRICT",
      );
      expect(constraints.get("listing_locations_listing_id_fkey")).toContain(
        "ON DELETE CASCADE",
      );
      expect(constraints.get("listing_locations_location_id_fkey")).toContain(
        "ON DELETE RESTRICT",
      );
    });

    it("adds a non-null updated_at column to listing_comments", async () => {
      const [rows] = await db().query(
        `SELECT is_nullable, column_default
           FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'listing_comments'
            AND column_name = 'updated_at'`,
      );

      const columns = rows as Array<{
        is_nullable: string;
        column_default: string | null;
      }>;

      expect(columns).toHaveLength(1);
      expect(columns[0].is_nullable).toBe("NO");
      expect(columns[0].column_default).toContain("now()");
    });

    it("renames image_url to object_key while preserving constraints", async () => {
      const [columnRows] = await db().query(
        `SELECT column_name, is_nullable, data_type, character_maximum_length
           FROM information_schema.columns
          WHERE table_schema = 'public'
            AND table_name = 'listing_images'
            AND column_name IN ('object_key', 'image_url')`,
      );

      const columns = new Map(
        (
          columnRows as Array<{
            column_name: string;
            is_nullable: string;
            data_type: string;
            character_maximum_length: number | null;
          }>
        ).map((row) => [row.column_name, row]),
      );

      expect(columns.has("image_url")).toBe(false);
      expect(columns.get("object_key")).toMatchObject({
        is_nullable: "NO",
        data_type: "character varying",
        character_maximum_length: 255,
      });

      const [indexRows] = await db().query(
        `SELECT indexname
           FROM pg_indexes
          WHERE schemaname = 'public'
            AND tablename = 'listing_images'
            AND indexname = 'listing_images_listing_id_display_order'`,
      );

      expect(indexRows).toHaveLength(1);

      const [constraintRows] = await db().query(
        `SELECT pg_get_constraintdef(oid) AS definition
           FROM pg_constraint
          WHERE conrelid = 'listing_images'::regclass
            AND conname = 'listing_images_listing_id_fkey'`,
      );

      expect(
        (constraintRows as Array<{ definition: string }>)[0].definition,
      ).toContain("REFERENCES listings(id) ON UPDATE CASCADE ON DELETE CASCADE");
    });
  });

  describe("migration rollback", () => {
    it("drops and recreates all listings tables", async () => {
      const queryInterface = db().getQueryInterface();
      const ordersMigration = require("../../migrations/20261230000000-create-orders-and-payments.js");

      // Roll back newer dependent orders migration before dropping listings tables.
      await ordersMigration.down(queryInterface);
      await migration.down(queryInterface, SequelizeLibrary);

      try {
        for (const table of listingTables) {
          await expect(tableExists(table)).resolves.toBe(false);
        }
      } finally {
        await migration.up(queryInterface, SequelizeLibrary);
        await alterationMigration.up(queryInterface, SequelizeLibrary);
        await locationRestrictionMigration.up(queryInterface, SequelizeLibrary);
        await renameListingImagesColumnMigration.up(
          queryInterface,
          SequelizeLibrary,
        );
        await categoriesConstraintMigration.up(
          queryInterface,
          SequelizeLibrary,
        );
        await ordersMigration.up(queryInterface, SequelizeLibrary);
      }

      for (const table of listingTables) {
        await expect(tableExists(table)).resolves.toBe(true);
      }
    });
  });

  describe("models", () => {
    it("registers every listings model with its table name", () => {
      const expected: Record<string, string> = {
        Categories: "categories",
        Listings: "listings",
        Services: "services",
        Skills: "skills",
        Products: "products",
        ProductWholesaleTiers: "product_wholesale_tiers",
        ListingImages: "listing_images",
        ListingLocations: "listing_locations",
        ListingViews: "listing_views",
        ListingComments: "listing_comments",
        ListingLikes: "listing_likes",
        ListingWishlists: "listing_wishlists",
        ListingCommentLikes: "listing_comment_likes",
        ListingReviews: "listing_reviews",
        ListingShares: "listing_shares",
      };

      for (const [modelName, tableName] of Object.entries(expected)) {
        const model = db().models[modelName];
        expect(model).toBeDefined();
        expect(model.getTableName()).toBe(tableName);
      }
    });

    it("initializes the important associations", () => {
      expect(Object.keys(Listings.associations)).toEqual(
        expect.arrayContaining([
          "shop",
          "category",
          "product",
          "service",
          "skill",
          "images",
          "listingLocations",
          "views",
          "comments",
          "likes",
          "wishlists",
          "reviews",
          "shares",
        ]),
      );

      expect(Object.keys(Products.associations)).toContain("wholesaleTiers");
      expect(Object.keys(ListingComments.associations)).toEqual(
        expect.arrayContaining([
          "listing",
          "user",
          "parentComment",
          "replies",
          "commentLikes",
        ]),
      );
      expect(Object.keys(Shops.associations)).toEqual(
        expect.arrayContaining(["categories", "listings"]),
      );
      expect(Object.keys(Locations.associations)).toContain("listingLocations");
      expect(Object.keys(Users.associations)).toEqual(
        expect.arrayContaining([
          "createdCategories",
          "listingViews",
          "listingComments",
          "listingLikes",
          "listingWishlists",
          "listingCommentLikes",
          "listingReviews",
          "listingShares",
        ]),
      );
    });
  });

  describe("data behavior", () => {
    beforeEach(async () => {
      await resetData();
    });

    it("applies defaults and persists JSONB and TEXT[] values", async () => {
      const { owner, shop, listing } = await createBase();

      expect(listing.isResellerProgramActive).toBe(false);
      expect(listing.listingStatus).toBeNull();
      expect(listing.tags).toBeNull();
      expect(listing.additionalAttributes).toBeNull();
      expect(listing.deletedAt).toBeNull();

      const populated = await Listings.create({
        displayName: "Populated Listing",
        listingType: "service",
        shopId: shop.id,
        tags: ["alpha", "beta"],
        additionalAttributes: { delivery: "instant", score: 4 },
        listingStatus: "draft",
        isResellerProgramActive: true,
      });

      await populated.reload();

      expect(populated.tags).toEqual(["alpha", "beta"]);
      expect(populated.additionalAttributes).toEqual({
        delivery: "instant",
        score: 4,
      });
      expect(populated.listingStatus).toBe("draft");
      expect(populated.isResellerProgramActive).toBe(true);

      const product = await Products.create({
        listingId: listing.id,
        unitPrice: "10.00",
      });

      expect(product.stockQuantity).toBe(1);
      expect(product.bulkOnly).toBe(false);
      expect(product.minOrderQuantity).toBe(1);

      const image = await ListingImages.create({
        listingId: listing.id,
        objectKey: `products/${listing.id}/image-1.png`,
      });

      expect(image.displayOrder).toBe(0);
      expect(image.createdAt).toBeInstanceOf(Date);
      expect(image.objectKey).toBe(`products/${listing.id}/image-1.png`);

      const view = await ListingViews.create({
        listingId: listing.id,
      });

      expect(view.userId).toBeNull();
      expect(view.viewedAt).toBeInstanceOf(Date);

      expect(owner.id).toBeDefined();
    });

    it("enforces the category public/shop visibility constraint", async () => {
      const { owner, shop } = await createBase();

      await expect(
        Categories.create({
          name: "Public Global",
          isPublic: true,
          shopId: null,
          createdBy: owner.id,
        }),
      ).resolves.toBeDefined();

      await expect(
        Categories.create({
          name: "Private Global",
          isPublic: false,
          shopId: null,
          createdBy: owner.id,
        }),
      ).resolves.toBeDefined();

      await expect(
        Categories.create({
          name: "Private Shop",
          isPublic: false,
          shopId: shop.id,
          createdBy: owner.id,
        }),
      ).resolves.toBeDefined();

      await expect(
        Categories.create({
          name: "Public Shop",
          isPublic: true,
          shopId: shop.id,
          createdBy: owner.id,
        }),
      ).rejects.toThrow();
    });

    it("supports product, service, and skill subtype relationships", async () => {
      const { owner, shop, category, listing } = await createBase();

      const product = await Products.create({
        listingId: listing.id,
        unitPrice: "10.00",
      });

      const serviceListing = await createListing(
        shop.id,
        category.id,
        "service",
      );
      const service = await Services.create({
        listingId: serviceListing.id,
        pricingModel: "per_hour",
        priceRate: "25.00",
      });

      const skillListing = await createListing(shop.id, category.id, "skill");
      const skill = await Skills.create({
        listingId: skillListing.id,
        pricingModel: "fixed_price",
        priceRate: "100.00",
      });

      const tier = await ProductWholesaleTiers.create({
        productListingId: listing.id,
        minQuantity: 5,
        unitPrice: "8.00",
      });

      expect(tier.productListingId).toBe(product.listingId);

      const loadedProduct = await Listings.findByPk(listing.id, {
        include: [{ model: Products, as: "product" }],
      });
      const loadedService = await Listings.findByPk(serviceListing.id, {
        include: [{ model: Services, as: "service" }],
      });
      const loadedSkill = await Listings.findByPk(skillListing.id, {
        include: [{ model: Skills, as: "skill" }],
      });
      const loadedProductWithTiers = await Products.findByPk(product.listingId, {
        include: [
          { model: ProductWholesaleTiers, as: "wholesaleTiers" },
        ],
      });

      expect(loadedProduct?.product?.listingId).toBe(listing.id);
      expect(loadedService?.service?.listingId).toBe(serviceListing.id);
      expect(loadedSkill?.skill?.listingId).toBe(skillListing.id);
      expect(loadedProductWithTiers?.wholesaleTiers).toHaveLength(1);
      expect(owner.id).toBeDefined();
    });

    it("rejects null required fields", async () => {
      const { owner, listing } = await createBase();

      await expect(
        Categories.create({ name: null } as never),
      ).rejects.toThrow();

      await expect(
        Products.create({ listingId: listing.id } as never),
      ).rejects.toThrow();

      await expect(
        ListingReviews.create({
          userId: owner.id,
          listingId: listing.id,
        } as never),
      ).rejects.toThrow();
    });

    it("rejects invalid foreign-key references", async () => {
      const { shop, listing } = await createBase();
      const missingId = "00000000-0000-4000-8000-000000000000";

      await expect(
        Listings.create({
          displayName: "Invalid Shop",
          listingType: "product",
          shopId: missingId,
        }),
      ).rejects.toThrow();

      await expect(
        Products.create({
          listingId: missingId,
          unitPrice: "10.00",
        }),
      ).rejects.toThrow();

      await expect(
        ProductWholesaleTiers.create({
          productListingId: missingId,
          minQuantity: 1,
          unitPrice: "1.00",
        }),
      ).rejects.toThrow();

      expect(shop.id).toBeDefined();
      expect(listing.id).toBeDefined();
    });

    it("rejects check-constraint violations", async () => {
      const { owner, shop, listing } = await createBase();

      await expect(
        Listings.create({
          displayName: "Bad Type",
          listingType: "invalid" as ListingType,
          shopId: shop.id,
        }),
      ).rejects.toThrow();

      await expect(
        Listings.create({
          displayName: "Bad Status",
          listingType: "product",
          listingStatus: "invalid" as never,
          shopId: shop.id,
        }),
      ).rejects.toThrow();

      await expect(
        Categories.create({
          name: "Invalid Public",
          isPublic: true,
          shopId: shop.id,
        }),
      ).rejects.toThrow();

      await expect(
        Products.create({
          listingId: listing.id,
          unitPrice: "0.00",
        }),
      ).rejects.toThrow();

      await expect(
        Products.create({
          listingId: listing.id,
          unitPrice: "10.00",
          stockQuantity: 0,
        }),
      ).rejects.toThrow();

      await expect(
        Products.create({
          listingId: listing.id,
          unitPrice: "10.00",
          minOrderQuantity: 0,
        }),
      ).rejects.toThrow();

      await expect(
        ListingReviews.create({
          rating: 6,
          userId: owner.id,
          listingId: listing.id,
        }),
      ).rejects.toThrow();

      const serviceListing = await createListing(shop.id, null, "service");
      await expect(
        Services.create({
          listingId: serviceListing.id,
          pricingModel: "invalid" as never,
        }),
      ).rejects.toThrow();
    });

    it("rejects duplicate unique combinations", async () => {
      const { location, owner, shop, listing } = await createBase();
      const reviewer = await createUser(location.id, "reviewer");
      const comment = await ListingComments.create({
        content: "A comment",
        listingId: listing.id,
        userId: owner.id,
      });

      await ListingLikes.create({ userId: owner.id, listingId: listing.id });
      await ListingWishlists.create({
        userId: owner.id,
        listingId: listing.id,
      });
      await ListingReviews.create({
        rating: 5,
        userId: reviewer.id,
        listingId: listing.id,
      });
      await ListingCommentLikes.create({
        userId: reviewer.id,
        listingCommentId: comment.id,
      });
      await ListingLocations.create({
        listingId: listing.id,
        locationId: location.id,
      });

      await Products.create({ listingId: listing.id, unitPrice: "10.00" });
      await ProductWholesaleTiers.create({
        productListingId: listing.id,
        minQuantity: 2,
        unitPrice: "9.00",
      });

      await expect(
        ListingLikes.create({ userId: owner.id, listingId: listing.id }),
      ).rejects.toThrow();
      await expect(
        ListingWishlists.create({
          userId: owner.id,
          listingId: listing.id,
        }),
      ).rejects.toThrow();
      await expect(
        ListingReviews.create({
          rating: 4,
          userId: reviewer.id,
          listingId: listing.id,
        }),
      ).rejects.toThrow();
      await expect(
        ListingCommentLikes.create({
          userId: reviewer.id,
          listingCommentId: comment.id,
        }),
      ).rejects.toThrow();
      await expect(
        ListingLocations.create({
          listingId: listing.id,
          locationId: location.id,
        }),
      ).rejects.toThrow();
      await expect(
        ProductWholesaleTiers.create({
          productListingId: listing.id,
          minQuantity: 2,
          unitPrice: "7.00",
        }),
      ).rejects.toThrow();

      expect(shop.id).toBeDefined();
    });

    it("cascades dependent rows when a listing is deleted", async () => {
      const { location, owner, listing } = await createBase();
      const reviewer = await createUser(location.id, "reviewer");

      await Products.create({ listingId: listing.id, unitPrice: "10.00" });
      await ListingImages.create({
        listingId: listing.id,
        objectKey: `products/${listing.id}/a.png`,
      });
      await ListingViews.create({ listingId: listing.id, userId: owner.id });
      await ListingReviews.create({
        rating: 5,
        userId: reviewer.id,
        listingId: listing.id,
      });
      await ListingShares.create({
        userId: reviewer.id,
        listingId: listing.id,
      });
      await ListingComments.create({
        content: "Cascade comment",
        listingId: listing.id,
        userId: owner.id,
      });
      await ListingLikes.create({
        userId: reviewer.id,
        listingId: listing.id,
      });
      await ListingWishlists.create({
        userId: reviewer.id,
        listingId: listing.id,
      });
      await ListingLocations.create({
        listingId: listing.id,
        locationId: location.id,
      });

      await listing.destroy();

      await expect(
        Products.count({ where: { listingId: listing.id } }),
      ).resolves.toBe(0);
      await expect(
        ListingImages.count({ where: { listingId: listing.id } }),
      ).resolves.toBe(0);
      await expect(
        ListingViews.count({ where: { listingId: listing.id } }),
      ).resolves.toBe(0);
      await expect(
        ListingReviews.count({ where: { listingId: listing.id } }),
      ).resolves.toBe(0);
      await expect(
        ListingShares.count({ where: { listingId: listing.id } }),
      ).resolves.toBe(0);
      await expect(
        ListingComments.count({ where: { listingId: listing.id } }),
      ).resolves.toBe(0);
      await expect(
        ListingLikes.count({ where: { listingId: listing.id } }),
      ).resolves.toBe(0);
      await expect(
        ListingWishlists.count({ where: { listingId: listing.id } }),
      ).resolves.toBe(0);
      await expect(
        ListingLocations.count({ where: { listingId: listing.id } }),
      ).resolves.toBe(0);
    });

    it("maintains updated_at for listing comments", async () => {
      const { owner, listing } = await createBase();
      const comment = await ListingComments.create({
        content: "Original content",
        listingId: listing.id,
        userId: owner.id,
      });

      expect(comment.createdAt).toBeInstanceOf(Date);
      expect(comment.updatedAt).toBeInstanceOf(Date);

      const createdAt = comment.createdAt.getTime();
      const initialUpdatedAt = comment.updatedAt.getTime();

      await comment.update({ content: "Edited content" });
      await comment.reload();

      expect(comment.content).toBe("Edited content");
      expect(comment.createdAt.getTime()).toBe(createdAt);
      expect(comment.updatedAt.getTime()).toBeGreaterThanOrEqual(
        initialUpdatedAt,
      );
    });

    it("restricts deleting a shop that still owns listings", async () => {
      const { shop } = await createBase();

      await expect(shop.destroy()).rejects.toThrow();
    });

    it("sets a listing category to null when the category is deleted", async () => {
      const { category, listing } = await createBase();

      await category.destroy();
      await listing.reload();

      expect(listing.categoryId).toBeNull();
    });

    it("cascades reviews when their reviewer is deleted", async () => {
      const { location, listing } = await createBase();
      const reviewer = await createUser(location.id, "reviewer");

      await ListingReviews.create({
        rating: 3,
        userId: reviewer.id,
        listingId: listing.id,
      });

      await reviewer.destroy();

      await expect(
        ListingReviews.count({ where: { userId: reviewer.id } }),
      ).resolves.toBe(0);
    });

    it("cascades comment likes when the comment is deleted", async () => {
      const { location, owner, listing } = await createBase();
      const reviewer = await createUser(location.id, "reviewer");
      const comment = await ListingComments.create({
        content: "Comment",
        listingId: listing.id,
        userId: owner.id,
      });

      await ListingCommentLikes.create({
        userId: reviewer.id,
        listingCommentId: comment.id,
      });

      await comment.destroy();

      await expect(
        ListingCommentLikes.count({
          where: { listingCommentId: comment.id },
        }),
      ).resolves.toBe(0);
    });

    it("restricts deleting a user who has comment likes", async () => {
      const { location, owner, listing } = await createBase();
      const reviewer = await createUser(location.id, "reviewer");
      const comment = await ListingComments.create({
        content: "Comment",
        listingId: listing.id,
        userId: owner.id,
      });

      await ListingCommentLikes.create({
        userId: reviewer.id,
        listingCommentId: comment.id,
      });

      await expect(reviewer.destroy()).rejects.toThrow();
    });

    it("sets reply parent to null when the parent comment is deleted", async () => {
      const { owner, listing } = await createBase();
      const parent = await ListingComments.create({
        content: "Parent",
        listingId: listing.id,
        userId: owner.id,
      });
      const reply = await ListingComments.create({
        content: "Reply",
        listingId: listing.id,
        userId: owner.id,
        parentCommentId: parent.id,
      });

      await parent.destroy();
      await reply.reload();

      expect(reply.parentCommentId).toBeNull();
    });

    it("sets a view user to null when a non-owner viewer is deleted", async () => {
      const { location, listing } = await createBase();
      const viewer = await createUser(location.id, "viewer");
      const view = await ListingViews.create({
        listingId: listing.id,
        userId: viewer.id,
      });

      await viewer.destroy();
      await view.reload();

      expect(view.userId).toBeNull();
    });

    it("restricts deleting a location used by a listing", async () => {
      const { listing } = await createBase();
      const listingLocation = await createLocation("Listing Location");

      await ListingLocations.create({
        listingId: listing.id,
        locationId: listingLocation.id,
      });

      await expect(listingLocation.destroy()).rejects.toThrow();

      await expect(
        ListingLocations.count({ where: { locationId: listingLocation.id } }),
      ).resolves.toBe(1);
      await expect(
        Listings.count({ where: { id: listing.id } }),
      ).resolves.toBe(1);
      await expect(
        Locations.count({ where: { id: listingLocation.id } }),
      ).resolves.toBe(1);
    });

    it("cascades wholesale tiers when their product is deleted", async () => {
      const { listing } = await createBase();
      const product = await Products.create({
        listingId: listing.id,
        unitPrice: "10.00",
      });

      await ProductWholesaleTiers.create({
        productListingId: listing.id,
        minQuantity: 3,
        unitPrice: "8.00",
      });

      await product.destroy();

      await expect(
        ProductWholesaleTiers.count({
          where: { productListingId: listing.id },
        }),
      ).resolves.toBe(0);
    });

    it("cascades comments when their listing is deleted", async () => {
      const { owner, listing } = await createBase();

      await ListingComments.create({
        content: "Cascade comment",
        listingId: listing.id,
        userId: owner.id,
      });

      await listing.destroy();

      await expect(
        ListingComments.count({ where: { listingId: listing.id } }),
      ).resolves.toBe(0);
    });
  });
});
