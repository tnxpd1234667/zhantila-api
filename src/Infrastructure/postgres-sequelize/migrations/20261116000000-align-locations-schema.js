'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      await queryInterface.addColumn(
        'locations',
        'created_at',
        {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('now()'),
        },
        { transaction },
      );

      await queryInterface.addColumn(
        'locations',
        'updated_at',
        {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('now()'),
        },
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "locations" DROP CONSTRAINT IF EXISTS "locations_type_check"`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "locations"
           ADD CONSTRAINT "locations_type_check"
           CHECK ("type" IN ('country', 'city', 'district', 'neighborhood'))`,
        { transaction },
      );

      await queryInterface.addIndex(
        'locations',
        ['country_code', 'type'],
        {
          name: 'locations_country_code_type',
          transaction,
        },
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
      await queryInterface.removeIndex(
        'locations',
        'locations_country_code_type',
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "locations" DROP CONSTRAINT IF EXISTS "locations_type_check"`,
        { transaction },
      );

      await queryInterface.sequelize.query(
        `ALTER TABLE "locations"
           ADD CONSTRAINT "locations_type_check"
           CHECK ("type" IN ('country', 'city', 'district', 'neighborhood'))`,
        { transaction },
      );

      await queryInterface.removeColumn('locations', 'updated_at', {
        transaction,
      });
      await queryInterface.removeColumn('locations', 'created_at', {
        transaction,
      });

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
