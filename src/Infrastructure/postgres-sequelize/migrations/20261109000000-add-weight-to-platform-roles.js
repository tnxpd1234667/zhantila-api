'use strict';

const { ROLE_WEIGHT_ENTRIES } = require('../seeding/data/role-weights');

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      await queryInterface.addColumn(
        'platform_roles',
        'weight',
        {
          type: Sequelize.INTEGER,
          allowNull: true,
        },
        { transaction }
      );

      for (const role of ROLE_WEIGHT_ENTRIES) {
        await queryInterface.bulkUpdate(
          'platform_roles',
          { weight: role.weight },
          { name: role.name },
          { transaction }
        );
      }

      await queryInterface.bulkUpdate(
        'platform_roles',
        { weight: 1 },
        { weight: null },
        { transaction }
      );

      await queryInterface.changeColumn(
        'platform_roles',
        'weight',
        {
          type: Sequelize.INTEGER,
          allowNull: false,
        },
        { transaction }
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
      await queryInterface.removeColumn('platform_roles', 'weight', {
        transaction,
      });

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
