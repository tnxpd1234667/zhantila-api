'use strict';

const UUID_DEFAULT = 'gen_random_uuid()';

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      const uuidPk = () => ({
        type: Sequelize.UUID,
        allowNull: false,
        primaryKey: true,
        defaultValue: Sequelize.literal(UUID_DEFAULT),
      });

      const now = () => ({
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal('now()'),
      });

      // 1. Categories
      await queryInterface.createTable(
        'categories',
        {
          id: uuidPk(),
          name: { type: Sequelize.STRING(255), allowNull: false },
          is_public: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          shop_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: 'shops', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'SET NULL',
          },
          created_by: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: 'users', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'SET NULL',
          },
          deleted_at: { type: Sequelize.DATE, allowNull: true },
          created_at: now(),
          updated_at: now(),
        },
        { transaction }
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "categories"
           ADD CONSTRAINT "categories_public_shop_check"
           CHECK (
             ("is_public" = TRUE AND "shop_id" IS NULL)
             OR ("is_public" = FALSE AND "shop_id" IS NOT NULL)
           )`,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `CREATE INDEX "categories_is_public_created_at"
           ON "categories" ("is_public", "created_at")
           WHERE "deleted_at" IS NULL`,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `CREATE INDEX "categories_shop_id_created_at"
           ON "categories" ("shop_id", "created_at")
           WHERE "deleted_at" IS NULL`,
        { transaction }
      );

      // 2. Listings
      await queryInterface.createTable(
        'listings',
        {
          id: uuidPk(),
          display_name: { type: Sequelize.STRING(255), allowNull: false },
          description: { type: Sequelize.TEXT, allowNull: true },
          tags: { type: Sequelize.ARRAY(Sequelize.TEXT), allowNull: true },
          additional_attributes: { type: Sequelize.JSONB, allowNull: true },
          listing_type: { type: Sequelize.STRING(20), allowNull: false },
          listing_status: { type: Sequelize.STRING(60), allowNull: true },
          is_reseller_program_active: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          deleted_at: { type: Sequelize.DATE, allowNull: true },
          shop_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'shops', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'RESTRICT',
          },
          category_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: 'categories', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'SET NULL',
          },
          published_at: { type: Sequelize.DATE, allowNull: true },
          created_at: now(),
          updated_at: now(),
        },
        { transaction }
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "listings"
           ADD CONSTRAINT "listings_type_check"
           CHECK ("listing_type" IN ('product', 'service', 'skill'))`,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "listings"
           ADD CONSTRAINT "listings_status_check"
           CHECK (
             "listing_status" IS NULL
             OR "listing_status" IN (
               'draft', 'pending_review', 'published',
               'rejected', 'archived', 'suspended'
             )
           )`,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `CREATE INDEX "listings_shop_id_created_at"
           ON "listings" ("shop_id", "created_at")
           WHERE "deleted_at" IS NULL`,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `CREATE INDEX "listings_listing_status_created_at"
           ON "listings" ("listing_status", "created_at")
           WHERE "deleted_at" IS NULL`,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `CREATE INDEX "listings_category_id_created_at"
           ON "listings" ("category_id", "created_at")
           WHERE "deleted_at" IS NULL`,
        { transaction }
      );

      // 3. Services
      await queryInterface.createTable(
        'services',
        {
          listing_id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            references: { model: 'listings', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'CASCADE',
          },
          pricing_model: { type: Sequelize.STRING(60), allowNull: true },
          price_rate: { type: Sequelize.DECIMAL(10, 2), allowNull: true },
        },
        { transaction }
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "services"
           ADD CONSTRAINT "services_pricing_model_check"
           CHECK (
             "pricing_model" IS NULL
             OR "pricing_model" IN (
               'fixed_price', 'per_hour', 'per_day', 'per_project'
             )
           )`,
        { transaction }
      );

      // 4. Skills
      await queryInterface.createTable(
        'skills',
        {
          listing_id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            references: { model: 'listings', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'CASCADE',
          },
          pricing_model: { type: Sequelize.STRING(60), allowNull: true },
          price_rate: { type: Sequelize.DECIMAL(10, 2), allowNull: true },
        },
        { transaction }
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "skills"
           ADD CONSTRAINT "skills_pricing_model_check"
           CHECK (
             "pricing_model" IS NULL
             OR "pricing_model" IN (
               'fixed_price', 'per_hour', 'per_day', 'per_project'
             )
           )`,
        { transaction }
      );

      // 5. Products
      await queryInterface.createTable(
        'products',
        {
          listing_id: {
            type: Sequelize.UUID,
            allowNull: false,
            primaryKey: true,
            references: { model: 'listings', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'CASCADE',
          },
          unit_price: { type: Sequelize.DECIMAL(10, 2), allowNull: false },
          stock_quantity: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 1,
          },
          bulk_only: {
            type: Sequelize.BOOLEAN,
            allowNull: false,
            defaultValue: false,
          },
          min_order_quantity: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 1,
          },
        },
        { transaction }
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "products"
           ADD CONSTRAINT "products_unit_price_check"
           CHECK ("unit_price" >= 1)`,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "products"
           ADD CONSTRAINT "products_stock_quantity_check"
           CHECK ("stock_quantity" >= 1)`,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "products"
           ADD CONSTRAINT "products_min_order_quantity_check"
           CHECK ("min_order_quantity" >= 1)`,
        { transaction }
      );

      // 6. Product Wholesale Tiers
      await queryInterface.createTable(
        'product_wholesale_tiers',
        {
          id: uuidPk(),
          product_listing_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'products', key: 'listing_id' },
            onUpdate: 'CASCADE',
            onDelete: 'RESTRICT',
          },
          min_quantity: { type: Sequelize.INTEGER, allowNull: false },
          unit_price: { type: Sequelize.DECIMAL(10, 2), allowNull: false },
        },
        { transaction }
      );

      await queryInterface.addConstraint('product_wholesale_tiers', {
        fields: ['product_listing_id', 'min_quantity'],
        type: 'unique',
        name: 'product_wholesale_tiers_product_listing_id_min_quantity_key',
        transaction,
      });

      await queryInterface.sequelize.query(
        `ALTER TABLE "product_wholesale_tiers"
           ADD CONSTRAINT "product_wholesale_tiers_min_quantity_check"
           CHECK ("min_quantity" >= 1)`,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "product_wholesale_tiers"
           ADD CONSTRAINT "product_wholesale_tiers_unit_price_check"
           CHECK ("unit_price" >= 0)`,
        { transaction }
      );

      // 7. Listing Images
      await queryInterface.createTable(
        'listing_images',
        {
          id: uuidPk(),
          listing_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'listings', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'CASCADE',
          },
          image_url: { type: Sequelize.STRING(255), allowNull: false },
          display_order: {
            type: Sequelize.INTEGER,
            allowNull: false,
            defaultValue: 0,
          },
          created_at: now(),
        },
        { transaction }
      );

      await queryInterface.addIndex(
        'listing_images',
        ['listing_id', 'display_order'],
        { name: 'listing_images_listing_id_display_order', transaction }
      );

      // 8. Listing Locations
      await queryInterface.createTable(
        'listing_locations',
        {
          id: uuidPk(),
          listing_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'listings', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'CASCADE',
          },
          location_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'locations', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'RESTRICT',
          },
        },
        { transaction }
      );

      await queryInterface.addConstraint('listing_locations', {
        fields: ['listing_id', 'location_id'],
        type: 'unique',
        name: 'listing_locations_listing_id_location_id_key',
        transaction,
      });

      await queryInterface.addIndex('listing_locations', ['location_id'], {
        name: 'listing_locations_location_id',
        transaction,
      });

      // 9. Listing Views
      await queryInterface.createTable(
        'listing_views',
        {
          view_id: uuidPk(),
          user_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: 'users', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'SET NULL',
          },
          listing_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'listings', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'CASCADE',
          },
          viewed_at: now(),
        },
        { transaction }
      );

      await queryInterface.sequelize.query(
        `CREATE INDEX "listing_views_user_id_viewed_at"
           ON "listing_views" ("user_id", "viewed_at" DESC)`,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `CREATE INDEX "listing_views_listing_id_viewed_at"
           ON "listing_views" ("listing_id", "viewed_at" DESC)`,
        { transaction }
      );

      // 10. Listing Comments
      await queryInterface.createTable(
        'listing_comments',
        {
          id: uuidPk(),
          content: { type: Sequelize.TEXT, allowNull: false },
          listing_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'listings', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'RESTRICT',
          },
          user_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'users', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'RESTRICT',
          },
          parent_comment_id: {
            type: Sequelize.UUID,
            allowNull: true,
            references: { model: 'listing_comments', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'SET NULL',
          },
          deleted_at: { type: Sequelize.DATE, allowNull: true },
          created_at: now(),
        },
        { transaction }
      );

      await queryInterface.sequelize.query(
        `CREATE INDEX "listing_comments_parent_comment_id_created_at"
           ON "listing_comments" ("parent_comment_id", "created_at")
           WHERE "deleted_at" IS NULL`,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `CREATE INDEX "listing_comments_user_id_created_at"
           ON "listing_comments" ("user_id", "created_at")
           WHERE "deleted_at" IS NULL`,
        { transaction }
      );

      await queryInterface.sequelize.query(
        `CREATE INDEX "listing_comments_listing_id_created_at"
           ON "listing_comments" ("listing_id", "created_at")
           WHERE "deleted_at" IS NULL`,
        { transaction }
      );

      // 11. Listing Likes
      await queryInterface.createTable(
        'listing_likes',
        {
          id: uuidPk(),
          user_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'users', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'CASCADE',
          },
          listing_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'listings', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'RESTRICT',
          },
          liked_at: now(),
        },
        { transaction }
      );

      await queryInterface.addConstraint('listing_likes', {
        fields: ['user_id', 'listing_id'],
        type: 'unique',
        name: 'listing_likes_user_id_listing_id_key',
        transaction,
      });

      await queryInterface.addIndex('listing_likes', ['listing_id', 'liked_at'], {
        name: 'listing_likes_listing_id_liked_at',
        transaction,
      });

      await queryInterface.addIndex('listing_likes', ['user_id', 'liked_at'], {
        name: 'listing_likes_user_id_liked_at',
        transaction,
      });

      // 12. Listing Wishlists
      await queryInterface.createTable(
        'listing_wishlists',
        {
          id: uuidPk(),
          user_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'users', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'RESTRICT',
          },
          listing_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'listings', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'RESTRICT',
          },
          added_at: now(),
        },
        { transaction }
      );

      await queryInterface.addConstraint('listing_wishlists', {
        fields: ['user_id', 'listing_id'],
        type: 'unique',
        name: 'listing_wishlists_user_id_listing_id_key',
        transaction,
      });

      await queryInterface.addIndex(
        'listing_wishlists',
        ['listing_id', 'added_at'],
        { name: 'listing_wishlists_listing_id_added_at', transaction }
      );

      await queryInterface.addIndex(
        'listing_wishlists',
        ['user_id', 'added_at'],
        { name: 'listing_wishlists_user_id_added_at', transaction }
      );

      // 13. Listing Comment Likes
      await queryInterface.createTable(
        'listing_comment_likes',
        {
          id: uuidPk(),
          user_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'users', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'RESTRICT',
          },
          listing_comment_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'listing_comments', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'CASCADE',
          },
          liked_at: now(),
        },
        { transaction }
      );

      await queryInterface.addConstraint('listing_comment_likes', {
        fields: ['user_id', 'listing_comment_id'],
        type: 'unique',
        name: 'listing_comment_likes_user_id_listing_comment_id_key',
        transaction,
      });

      await queryInterface.addIndex(
        'listing_comment_likes',
        ['listing_comment_id', 'liked_at'],
        { name: 'listing_comment_likes_listing_comment_id_liked_at', transaction }
      );

      // 14. Listing Reviews
      await queryInterface.createTable(
        'listing_reviews',
        {
          id: uuidPk(),
          rating: { type: Sequelize.INTEGER, allowNull: false },
          comment: { type: Sequelize.TEXT, allowNull: true },
          user_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'users', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'CASCADE',
          },
          listing_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'listings', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'CASCADE',
          },
          reviewed_at: now(),
        },
        { transaction }
      );

      await queryInterface.addConstraint('listing_reviews', {
        fields: ['user_id', 'listing_id'],
        type: 'unique',
        name: 'listing_reviews_user_id_listing_id_key',
        transaction,
      });

      await queryInterface.sequelize.query(
        `ALTER TABLE "listing_reviews"
           ADD CONSTRAINT "listing_reviews_rating_check"
           CHECK ("rating" BETWEEN 1 AND 5)`,
        { transaction }
      );

      await queryInterface.addIndex(
        'listing_reviews',
        ['listing_id', 'reviewed_at'],
        { name: 'listing_reviews_listing_id_reviewed_at', transaction }
      );

      await queryInterface.addIndex('listing_reviews', ['listing_id', 'rating'], {
        name: 'listing_reviews_listing_id_rating',
        transaction,
      });

      await queryInterface.addIndex(
        'listing_reviews',
        ['user_id', 'reviewed_at'],
        { name: 'listing_reviews_user_id_reviewed_at', transaction }
      );

      // 15. Listing Shares
      await queryInterface.createTable(
        'listing_shares',
        {
          id: uuidPk(),
          user_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'users', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'RESTRICT',
          },
          listing_id: {
            type: Sequelize.UUID,
            allowNull: false,
            references: { model: 'listings', key: 'id' },
            onUpdate: 'CASCADE',
            onDelete: 'CASCADE',
          },
          shared_at: now(),
        },
        { transaction }
      );

      await queryInterface.addIndex(
        'listing_shares',
        ['listing_id', 'shared_at'],
        { name: 'listing_shares_listing_id_shared_at', transaction }
      );

      await queryInterface.addIndex(
        'listing_shares',
        ['user_id', 'shared_at'],
        { name: 'listing_shares_user_id_shared_at', transaction }
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      const tables = [
        'listing_shares',
        'listing_reviews',
        'listing_comment_likes',
        'listing_wishlists',
        'listing_likes',
        'listing_comments',
        'listing_views',
        'listing_locations',
        'listing_images',
        'product_wholesale_tiers',
        'products',
        'skills',
        'services',
        'listings',
        'categories',
      ];

      for (const table of tables) {
        await queryInterface.dropTable(table, { transaction });
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
