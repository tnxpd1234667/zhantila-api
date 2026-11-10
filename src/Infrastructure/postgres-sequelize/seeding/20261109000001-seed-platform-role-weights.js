'use strict';

const { ROLE_WEIGHT_ENTRIES } = require('./data/role-weights');

module.exports = {
  async up(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      for (const role of ROLE_WEIGHT_ENTRIES) {
        await queryInterface.bulkUpdate(
          'platform_roles',
          { weight: role.weight },
          { name: role.name },
          { transaction }
        );
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down() {},
};
