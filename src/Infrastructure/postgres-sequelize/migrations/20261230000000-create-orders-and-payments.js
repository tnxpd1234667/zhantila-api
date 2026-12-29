'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable("orders", {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      buyer_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "users", key: "id" },
        onDelete: "RESTRICT",
      },
      shop_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "shops", key: "id" },
        onDelete: "RESTRICT",
      },
      idempotency_key: {
        type: Sequelize.STRING(128),
        allowNull: true,
      },
      order_status: {
        type: Sequelize.STRING(32),
        allowNull: false,
        defaultValue: "pending",
      },
      payment_status: {
        type: Sequelize.STRING(32),
        allowNull: false,
        defaultValue: "pending",
      },
      currency: {
        type: Sequelize.STRING(3),
        allowNull: false,
        defaultValue: "ETB",
      },
      subtotal_amount: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
      },
      total_amount: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
      },
      notes: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      cancelled_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      cancel_reason: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("NOW()"),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("NOW()"),
      },
    });

    await queryInterface.addIndex("orders", ["buyer_id", "created_at"]);
    await queryInterface.addIndex("orders", ["shop_id", "created_at"]);
    await queryInterface.addIndex("orders", ["buyer_id", "idempotency_key"], {
      unique: true,
      where: { idempotency_key: { [Sequelize.Op.ne]: null } },
      name: "orders_buyer_idempotency_key_unique",
    });

    await queryInterface.createTable("order_items", {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      order_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "orders", key: "id" },
        onDelete: "CASCADE",
      },
      listing_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: "listings", key: "id" },
        onDelete: "SET NULL",
      },
      listing_title_snapshot: {
        type: Sequelize.STRING(255),
        allowNull: false,
      },
      quantity: {
        type: Sequelize.INTEGER,
        allowNull: false,
      },
      unit_price_snapshot: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
      },
      applied_tier_min_quantity: {
        type: Sequelize.INTEGER,
        allowNull: true,
      },
      line_total: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("NOW()"),
      },
    });

    await queryInterface.addIndex("order_items", ["order_id"]);

    await queryInterface.createTable("payment_attempts", {
      id: {
        type: Sequelize.UUID,
        defaultValue: Sequelize.UUIDV4,
        primaryKey: true,
        allowNull: false,
      },
      order_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "orders", key: "id" },
        onDelete: "CASCADE",
      },
      provider: {
        type: Sequelize.STRING(32),
        allowNull: false,
        defaultValue: "chapa",
      },
      tx_ref: {
        type: Sequelize.STRING(128),
        allowNull: false,
        unique: true,
      },
      provider_reference: {
        type: Sequelize.STRING(255),
        allowNull: true,
      },
      amount: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
      },
      currency: {
        type: Sequelize.STRING(3),
        allowNull: false,
        defaultValue: "ETB",
      },
      status: {
        type: Sequelize.STRING(32),
        allowNull: false,
        defaultValue: "pending",
      },
      checkout_url: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      failure_reason: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      verified_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("NOW()"),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("NOW()"),
      },
    });

    await queryInterface.addIndex("payment_attempts", ["order_id", "created_at"]);
  },

  async down(queryInterface) {
    await queryInterface.dropTable("payment_attempts");
    await queryInterface.dropTable("order_items");
    await queryInterface.dropTable("orders");
  },
};
