"use strict";

const SNAPSHOT_COLUMNS = [
  ["provider", (Sequelize) => ({ type: Sequelize.STRING(32), allowNull: true })],
  ["provider_place_id", (Sequelize) => ({ type: Sequelize.STRING(255), allowNull: true })],
  ["formatted_address", (Sequelize) => ({ type: Sequelize.TEXT, allowNull: true })],
  ["city", (Sequelize) => ({ type: Sequelize.STRING(120), allowNull: true })],
  ["state", (Sequelize) => ({ type: Sequelize.STRING(120), allowNull: true })],
  ["country", (Sequelize) => ({ type: Sequelize.STRING(120), allowNull: true })],
  ["country_code", (Sequelize) => ({ type: Sequelize.STRING(8), allowNull: true })],
  ["latitude", (Sequelize) => ({ type: Sequelize.DOUBLE, allowNull: true })],
  ["longitude", (Sequelize) => ({ type: Sequelize.DOUBLE, allowNull: true })],
  ["attribution", (Sequelize) => ({ type: Sequelize.TEXT, allowNull: true })],
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    for (const table of ["shop_locations", "listing_locations"]) {
      for (const [col, def] of SNAPSHOT_COLUMNS) {
        await queryInterface.addColumn(table, col, def(Sequelize));
      }
      await queryInterface.addIndex(table, ["provider", "provider_place_id"], {
        name: `${table}_provider_place_id_idx`,
      });
    }
  },

  async down(queryInterface) {
    for (const table of ["listing_locations", "shop_locations"]) {
      await queryInterface.removeIndex(table, `${table}_provider_place_id_idx`);
      for (const [col] of [...SNAPSHOT_COLUMNS].reverse()) {
        await queryInterface.removeColumn(table, col);
      }
    }
  },
};
