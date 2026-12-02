import "dotenv/config";
import "reflect-metadata";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { Sequelize as SequelizeCore } from "sequelize";
import { Sequelize } from "sequelize-typescript";
import {
  AuditLogs,
  Categories,
  ListingCommentLikes,
  ListingComments,
  ListingImages,
  ListingLikes,
  ListingLocations,
  ListingReviews,
  ListingShares,
  Listings,
  ListingViews,
  ListingWishlists,
  LocationRequests,
  Locations,
  PlatformPermissions,
  PlatformRolePermissions,
  PlatformRoles,
  PlatformSettings,
  PlatformUserRoles,
  ProductWholesaleTiers,
  Products,
  Services,
  ShopFollows,
  ShopLocations,
  Shops,
  Skills,
  Users,
  UserSettings,
} from "../../models";

const TEST_DB_NAME = process.env.DB_TEST_NAME;
const DB_NAME = process.env.DB_NAME;

function requireTestDatabaseName(): string {
  if (!TEST_DB_NAME) {
    throw new Error("DB_TEST_NAME must be set to run database tests.");
  }

  if (TEST_DB_NAME === DB_NAME) {
    throw new Error("Database tests must not run against the development database.");
  }

  return TEST_DB_NAME;
}

export async function ensureTestDatabase(): Promise<void> {
  const database = requireTestDatabaseName();

  const admin = new SequelizeCore({
    dialect: "postgres",
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 5432,
    database: "postgres",
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    logging: false,
  });

  try {
    const [rows] = await admin.query(
      "SELECT 1 FROM pg_database WHERE datname = :database",
      { replacements: { database } },
    );

    if ((rows as unknown[]).length === 0) {
      const quoted = `"${database.replace(/"/g, '""')}"`;
      await admin.query(`CREATE DATABASE ${quoted}`);
    }
  } finally {
    await admin.close();
  }
}

export function runTestMigrations(): void {
  requireTestDatabaseName();

  const cliPath = path.resolve(
    process.cwd(),
    "node_modules",
    ".bin",
    "sequelize-cli",
  );

  execFileSync(cliPath, ["db:migrate"], {
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: "test" },
    stdio: "pipe",
  });
}

export function createTestSequelize(): Sequelize {
  requireTestDatabaseName();

  return new Sequelize({
    dialect: "postgres",
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 5432,
    database: TEST_DB_NAME,
    username: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    logging: false,
    models: [
      Locations,
      Users,
      LocationRequests,
      PlatformRoles,
      PlatformPermissions,
      PlatformUserRoles,
      PlatformRolePermissions,
      Shops,
      ShopFollows,
      ShopLocations,
      PlatformSettings,
      UserSettings,
      AuditLogs,
      Categories,
      Listings,
      Services,
      Skills,
      Products,
      ProductWholesaleTiers,
      ListingImages,
      ListingLocations,
      ListingViews,
      ListingComments,
      ListingLikes,
      ListingWishlists,
      ListingCommentLikes,
      ListingReviews,
      ListingShares,
    ],
  });
}
