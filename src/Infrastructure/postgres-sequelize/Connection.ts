import { Sequelize } from "sequelize-typescript";
import {
  AuditLogs,
  LocationRequests,
  Locations,
  PlatformPermissions,
  PlatformRolePermissions,
  PlatformRoles,
  PlatformSettings,
  PlatformUserRoles,
  ShopFollows,
  ShopLocations,
  Shops,
  Users,
  UserSettings,
} from "./models";


const sequelize = new Sequelize({
  dialect: "postgres",
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME,
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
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
  ],
  logging: false,
});

export async function connectDatabase(): Promise<void> {
  try {
    await sequelize.authenticate();
    console.log("PostgreSQL connection established successfully.");
  } catch (error) {
    console.error("Unable to connect to PostgreSQL:", error);
    throw error;
  }
}


export default sequelize;