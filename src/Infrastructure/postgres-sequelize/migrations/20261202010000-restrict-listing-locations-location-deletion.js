'use strict';

const CONSTRAINT = 'listing_locations_location_id_fkey';

async function replaceLocationForeignKey(queryInterface, transaction, onDelete) {
  await queryInterface.removeConstraint('listing_locations', CONSTRAINT, {
    transaction,
  });

  await queryInterface.addConstraint('listing_locations', {
    fields: ['location_id'],
    type: 'foreign key',
    name: CONSTRAINT,
    references: { table: 'locations', field: 'id' },
    onUpdate: 'CASCADE',
    onDelete,
    transaction,
  });
}

module.exports = {
  async up(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      await replaceLocationForeignKey(queryInterface, transaction, 'RESTRICT');
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      await replaceLocationForeignKey(queryInterface, transaction, 'CASCADE');
      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
