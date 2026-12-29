'use strict';

// Additive account preference. Existing location IDs and relationships remain intact.
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("users", "location_preference", {
      type: Sequelize.JSONB,
      allowNull: true,
    });
  },
  async down(queryInterface) {
    await queryInterface.removeColumn("users", "location_preference");
  },
};
