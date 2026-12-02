'use strict';

const FOREIGN_KEYS = [
  {
    table: 'product_wholesale_tiers',
    name: 'product_wholesale_tiers_product_listing_id_fkey',
    fields: ['product_listing_id'],
    referencedTable: 'products',
    referencedField: 'listing_id',
    onDelete: 'CASCADE',
  },
  {
    table: 'listing_comments',
    name: 'listing_comments_listing_id_fkey',
    fields: ['listing_id'],
    referencedTable: 'listings',
    referencedField: 'id',
    onDelete: 'CASCADE',
  },
  {
    table: 'listing_likes',
    name: 'listing_likes_listing_id_fkey',
    fields: ['listing_id'],
    referencedTable: 'listings',
    referencedField: 'id',
    onDelete: 'CASCADE',
  },
  {
    table: 'listing_wishlists',
    name: 'listing_wishlists_listing_id_fkey',
    fields: ['listing_id'],
    referencedTable: 'listings',
    referencedField: 'id',
    onDelete: 'CASCADE',
  },
  {
    table: 'listing_locations',
    name: 'listing_locations_location_id_fkey',
    fields: ['location_id'],
    referencedTable: 'locations',
    referencedField: 'id',
    onDelete: 'CASCADE',
  },
];

async function replaceForeignKeys(queryInterface, transaction, onDelete) {
  for (const foreignKey of FOREIGN_KEYS) {
    await queryInterface.removeConstraint(foreignKey.table, foreignKey.name, {
      transaction,
    });

    await queryInterface.addConstraint(foreignKey.table, {
      fields: foreignKey.fields,
      type: 'foreign key',
      name: foreignKey.name,
      references: {
        table: foreignKey.referencedTable,
        field: foreignKey.referencedField,
      },
      onUpdate: 'CASCADE',
      onDelete,
      transaction,
    });
  }
}

module.exports = {
  async up(queryInterface, Sequelize) {
    const transaction = await queryInterface.sequelize.transaction();

    try {
      await replaceForeignKeys(queryInterface, transaction, 'CASCADE');

      await queryInterface.addColumn(
        'listing_comments',
        'updated_at',
        {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal('now()'),
        },
        { transaction },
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
      await queryInterface.removeColumn('listing_comments', 'updated_at', {
        transaction,
      });

      await replaceForeignKeys(queryInterface, transaction, 'RESTRICT');

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
};
