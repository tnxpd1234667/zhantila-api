'use strict';

/**
 * Rename listing_images.image_url to listing_images.object_key.
 *
 * The value is intentionally carried over unchanged. Renaming the column does
 * not convert an existing public URL into a storage object key; databases that
 * already contain image_url values must run a separate data backfill before
 * the API can derive public URLs from those rows.
 *
 * PostgreSQL's RENAME COLUMN preserves the column type, NOT NULL constraint,
 * the existing primary key, the listing_images_listing_id_display_order index,
 * and the listing_id foreign key.
 *
 * The migration also normalizes a short-lived, unreleased object-storage
 * variant that added object_key/content_type/size_bytes next to image_url.
 * That shape is collapsed back to the required schema without changing the
 * stored object key values.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      const columns = await queryInterface.describeTable('listing_images', {
        transaction,
      });

      if (columns.image_url) {
        await queryInterface.renameColumn(
          'listing_images',
          'image_url',
          'object_key',
          { transaction },
        );
      } else if (!columns.object_key) {
        throw new Error(
          'listing_images has neither image_url nor object_key.',
        );
      }

      if (columns.size_bytes) {
        await queryInterface.sequelize.query(
          'ALTER TABLE "listing_images" DROP CONSTRAINT IF EXISTS "listing_images_size_bytes_check"',
          { transaction },
        );

        await queryInterface.removeColumn(
          'listing_images',
          'size_bytes',
          { transaction },
        );
      }

      if (columns.content_type) {
        await queryInterface.removeColumn(
          'listing_images',
          'content_type',
          { transaction },
        );
      }

      await queryInterface.sequelize.query(
        'DROP INDEX IF EXISTS "listing_images_object_key_unique"',
        { transaction },
      );

      await queryInterface.changeColumn(
        'listing_images',
        'object_key',
        { type: Sequelize.STRING(255), allowNull: false },
        { transaction },
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      const columns = await queryInterface.describeTable('listing_images', {
        transaction,
      });

      if (!columns.image_url && columns.object_key) {
        await queryInterface.renameColumn(
          'listing_images',
          'object_key',
          'image_url',
          { transaction },
        );
      }

      await queryInterface.changeColumn(
        'listing_images',
        'image_url',
        { type: Sequelize.STRING(255), allowNull: false },
        { transaction },
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
