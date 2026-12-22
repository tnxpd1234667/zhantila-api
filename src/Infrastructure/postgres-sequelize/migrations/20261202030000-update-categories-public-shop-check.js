'use strict';

/**
 * Categories may be public only when they are not owned by a shop.
 *
 * Previous rule: public <=> global (shop_id IS NULL).
 * New rule: a shop-owned category (shop_id IS NOT NULL) must be private;
 * global categories (shop_id IS NULL) may be either public or private.
 *
 * Existing rows are never modified. The migration fails before changing the
 * constraint if any existing row violates the new rule.
 */
module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      const [rows] = await queryInterface.sequelize.query(
        `SELECT COUNT(*)::int AS count
           FROM "categories"
          WHERE "shop_id" IS NOT NULL AND "is_public" = TRUE`,
        { transaction },
      );

      if (Number(rows[0].count) > 0) {
        throw new Error(
          `Cannot apply categories_public_shop_check: ${rows[0].count} category row(s) have shop_id set with is_public = true.`,
        );
      }

      await queryInterface.sequelize.query(
        'ALTER TABLE "categories" DROP CONSTRAINT IF EXISTS "categories_public_shop_check"',
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "categories"
           ADD CONSTRAINT "categories_public_shop_check"
           CHECK (
             "shop_id" IS NULL OR "is_public" = FALSE
           )`,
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
      const [rows] = await queryInterface.sequelize.query(
        `SELECT COUNT(*)::int AS count
           FROM "categories"
          WHERE ("shop_id" IS NULL AND "is_public" = FALSE)
             OR ("shop_id" IS NOT NULL AND "is_public" = TRUE)`,
        { transaction },
      );

      if (Number(rows[0].count) > 0) {
        throw new Error(
          `Cannot restore categories_public_shop_check: ${rows[0].count} category row(s) violate the previous public/shop rule.`,
        );
      }

      await queryInterface.sequelize.query(
        'ALTER TABLE "categories" DROP CONSTRAINT IF EXISTS "categories_public_shop_check"',
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "categories"
           ADD CONSTRAINT "categories_public_shop_check"
           CHECK (
             ("is_public" = TRUE AND "shop_id" IS NULL)
             OR ("is_public" = FALSE AND "shop_id" IS NOT NULL)
           )`,
        { transaction },
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
