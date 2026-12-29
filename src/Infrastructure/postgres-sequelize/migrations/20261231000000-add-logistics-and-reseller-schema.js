"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    // 1. Orders: permanent delivery address, distance, fee & policy snapshots
    await queryInterface.addColumn("orders", "delivery_country", {
      type: Sequelize.STRING(120),
      allowNull: true,
    });
    await queryInterface.addColumn("orders", "delivery_state", {
      type: Sequelize.STRING(120),
      allowNull: true,
    });
    await queryInterface.addColumn("orders", "delivery_neighborhood", {
      type: Sequelize.STRING(255),
      allowNull: true,
    });
    await queryInterface.addColumn("orders", "delivery_lat", {
      type: Sequelize.DOUBLE,
      allowNull: true,
    });
    await queryInterface.addColumn("orders", "delivery_lng", {
      type: Sequelize.DOUBLE,
      allowNull: true,
    });
    await queryInterface.addColumn("orders", "origin_lat", {
      type: Sequelize.DOUBLE,
      allowNull: true,
    });
    await queryInterface.addColumn("orders", "origin_lng", {
      type: Sequelize.DOUBLE,
      allowNull: true,
    });
    await queryInterface.addColumn("orders", "distance_meters", {
      type: Sequelize.INTEGER,
      allowNull: true,
    });
    await queryInterface.addColumn("orders", "delivery_fee", {
      type: Sequelize.DECIMAL(12, 2),
      allowNull: false,
      defaultValue: "0.00",
    });
    await queryInterface.addColumn("orders", "delivery_rate_snapshot", {
      type: Sequelize.JSONB,
      allowNull: true,
    });
    await queryInterface.addColumn("orders", "return_policy_snapshot", {
      type: Sequelize.JSONB,
      allowNull: true,
    });

    // 2. Order fulfillments (seller-managed delivery)
    await queryInterface.createTable("order_fulfillments", {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        allowNull: false,
        defaultValue: Sequelize.UUIDV4,
      },
      order_id: {
        type: Sequelize.UUID,
        allowNull: false,
        unique: true,
        references: { model: "orders", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      status: {
        type: Sequelize.STRING(32),
        allowNull: false,
        defaultValue: "pending",
      },
      courier_name: {
        type: Sequelize.STRING(120),
        allowNull: true,
      },
      tracking_reference: {
        type: Sequelize.STRING(120),
        allowNull: true,
      },
      dispatched_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      delivered_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn("NOW"),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn("NOW"),
      },
    });

    // 3. Fulfillment tracking events
    await queryInterface.createTable("fulfillment_tracking_events", {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        allowNull: false,
        defaultValue: Sequelize.UUIDV4,
      },
      fulfillment_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "order_fulfillments", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      status: {
        type: Sequelize.STRING(32),
        allowNull: false,
      },
      note: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      latitude: {
        type: Sequelize.DOUBLE,
        allowNull: true,
      },
      longitude: {
        type: Sequelize.DOUBLE,
        allowNull: true,
      },
      created_by_user_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: "users", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "SET NULL",
      },
      event_key: {
        type: Sequelize.STRING(128),
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn("NOW"),
      },
    });

    await queryInterface.addIndex(
      "fulfillment_tracking_events",
      ["fulfillment_id", "event_key"],
      {
        name: "fulfillment_tracking_events_fulfillment_event_key_uq",
        unique: true,
        where: { event_key: { [Sequelize.Op.ne]: null } },
      },
    );

    // 4. Return requests & exact refund snapshots
    await queryInterface.createTable("return_requests", {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        allowNull: false,
        defaultValue: Sequelize.UUIDV4,
      },
      order_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "orders", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      buyer_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "users", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "RESTRICT",
      },
      reason: {
        type: Sequelize.TEXT,
        allowNull: false,
      },
      status: {
        type: Sequelize.STRING(32),
        allowNull: false,
        defaultValue: "requested",
      },
      policy_type_snapshot: {
        type: Sequelize.STRING(32),
        allowNull: false,
      },
      order_amount_snapshot: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
      },
      penalty_amount: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
        defaultValue: "0.00",
      },
      reseller_commission_deducted: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
        defaultValue: "0.00",
      },
      refund_amount: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
        defaultValue: "0.00",
      },
      currency: {
        type: Sequelize.STRING(3),
        allowNull: false,
        defaultValue: "ETB",
      },
      resolution_note: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      resolved_by_user_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: "users", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "SET NULL",
      },
      resolved_at: {
        type: Sequelize.DATE,
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn("NOW"),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn("NOW"),
      },
    });

    await queryInterface.addIndex("return_requests", ["order_id"], {
      name: "return_requests_order_id_idx",
    });

    // 5. Reseller commission percentage on listings
    await queryInterface.addColumn("listings", "reseller_commission_percent", {
      type: Sequelize.DECIMAL(5, 2),
      allowNull: true,
    });

    // 6. Referral links
    await queryInterface.createTable("referral_links", {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        allowNull: false,
        defaultValue: Sequelize.UUIDV4,
      },
      code: {
        type: Sequelize.STRING(64),
        allowNull: false,
        unique: true,
      },
      listing_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "listings", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      reseller_user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "users", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn("NOW"),
      },
    });

    await queryInterface.addIndex(
      "referral_links",
      ["listing_id", "reseller_user_id"],
      {
        name: "referral_links_listing_reseller_uq",
        unique: true,
      },
    );

    // 7. Referral attributions (first qualifying sharer, 30-day window)
    await queryInterface.createTable("referral_attributions", {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        allowNull: false,
        defaultValue: Sequelize.UUIDV4,
      },
      referral_link_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "referral_links", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      listing_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "listings", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      buyer_user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "users", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      reseller_user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "users", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      attributed_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn("NOW"),
      },
      expires_at: {
        type: Sequelize.DATE,
        allowNull: false,
      },
      consumed_by_order_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: "orders", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "SET NULL",
      },
    });

    await queryInterface.addIndex(
      "referral_attributions",
      ["listing_id", "buyer_user_id", "expires_at"],
      { name: "referral_attributions_listing_buyer_expires_idx" },
    );

    // 8. Reseller commissions (immutable order item snapshots)
    await queryInterface.createTable("reseller_commissions", {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        allowNull: false,
        defaultValue: Sequelize.UUIDV4,
      },
      order_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "orders", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      order_item_id: {
        type: Sequelize.UUID,
        allowNull: false,
        unique: true,
        references: { model: "order_items", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      listing_id: {
        type: Sequelize.UUID,
        allowNull: true,
        references: { model: "listings", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "SET NULL",
      },
      reseller_user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "users", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "RESTRICT",
      },
      commission_percent_snapshot: {
        type: Sequelize.DECIMAL(5, 2),
        allowNull: false,
      },
      commission_base_amount: {
        type: Sequelize.DECIMAL(12, 2),
        allowNull: false,
      },
      commission_amount: {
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
        defaultValue: "accrued",
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn("NOW"),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn("NOW"),
      },
    });

    await queryInterface.addIndex("reseller_commissions", ["order_id"], {
      name: "reseller_commissions_order_id_idx",
    });
    await queryInterface.addIndex("reseller_commissions", ["reseller_user_id"], {
      name: "reseller_commissions_reseller_user_id_idx",
    });

    // 9. Reseller payouts (persistent payout intents; never fake completed transfer)
    await queryInterface.createTable("reseller_payouts", {
      id: {
        type: Sequelize.UUID,
        primaryKey: true,
        allowNull: false,
        defaultValue: Sequelize.UUIDV4,
      },
      commission_id: {
        type: Sequelize.UUID,
        allowNull: false,
        unique: true,
        references: { model: "reseller_commissions", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "CASCADE",
      },
      reseller_user_id: {
        type: Sequelize.UUID,
        allowNull: false,
        references: { model: "users", key: "id" },
        onUpdate: "CASCADE",
        onDelete: "RESTRICT",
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
      provider: {
        type: Sequelize.STRING(64),
        allowNull: false,
        defaultValue: "unconfigured",
      },
      provider_reference: {
        type: Sequelize.STRING(128),
        allowNull: true,
      },
      status: {
        type: Sequelize.STRING(32),
        allowNull: false,
        defaultValue: "pending_provider",
      },
      failure_reason: {
        type: Sequelize.TEXT,
        allowNull: true,
      },
      created_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn("NOW"),
      },
      updated_at: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.fn("NOW"),
      },
    });
  },

  async down(queryInterface) {
    await queryInterface.dropTable("reseller_payouts");
    await queryInterface.dropTable("reseller_commissions");
    await queryInterface.dropTable("referral_attributions");
    await queryInterface.dropTable("referral_links");
    await queryInterface.removeColumn("listings", "reseller_commission_percent");
    await queryInterface.dropTable("return_requests");
    await queryInterface.dropTable("fulfillment_tracking_events");
    await queryInterface.dropTable("order_fulfillments");
    await queryInterface.removeColumn("orders", "return_policy_snapshot");
    await queryInterface.removeColumn("orders", "delivery_rate_snapshot");
    await queryInterface.removeColumn("orders", "delivery_fee");
    await queryInterface.removeColumn("orders", "distance_meters");
    await queryInterface.removeColumn("orders", "origin_lng");
    await queryInterface.removeColumn("orders", "origin_lat");
    await queryInterface.removeColumn("orders", "delivery_lng");
    await queryInterface.removeColumn("orders", "delivery_lat");
    await queryInterface.removeColumn("orders", "delivery_neighborhood");
    await queryInterface.removeColumn("orders", "delivery_state");
    await queryInterface.removeColumn("orders", "delivery_country");
  },
};
