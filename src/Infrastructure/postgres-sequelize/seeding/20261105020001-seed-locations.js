'use strict';

const { LOCATIONS } = require('./data/location');

const LOCATION_TYPES = ['country', 'city', 'district'];

module.exports = {
  async up(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      for (const type of LOCATION_TYPES) {
        const records = LOCATIONS.filter((location) => location.type === type);

        if (records.length > 0) {
          await queryInterface.bulkInsert('locations', records, {
            ignoreDuplicates: true,
            transaction,
          });
        }
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      for (const type of [...LOCATION_TYPES].reverse()) {
        const ids = LOCATIONS.filter(
          (location) => location.type === type
        ).map((location) => location.id);

        if (ids.length > 0) {
          await queryInterface.bulkDelete(
            'locations',
            { id: ids },
            { transaction }
          );
        }
      }

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
