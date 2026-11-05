'use strict';

const { PLATFORM_SETTINGS } = require('./data/platform-settings');

module.exports = {
  async up(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      const timestamp = new Date();
      const records = PLATFORM_SETTINGS.map((setting) => ({
        key: setting.key,
        value: JSON.stringify(setting.value),
        description: setting.description,
        updated_by_user_id: setting.updated_by_user_id,
        created_at: timestamp,
        updated_at: timestamp,
      }));

      await queryInterface.bulkInsert('platform_settings', records, {
        ignoreDuplicates: true,
        transaction,
      });

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },

  async down(queryInterface) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      await queryInterface.bulkDelete(
        'platform_settings',
        { key: PLATFORM_SETTINGS.map((setting) => setting.key) },
        { transaction }
      );

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
