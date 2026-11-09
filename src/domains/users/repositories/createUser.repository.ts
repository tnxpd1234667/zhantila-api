import type Redis from "ioredis";
import { QueryTypes, type Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import { CustomerRoleNotFoundError } from "../errors/user.errors";
import { PlatformRoles } from "../../../Infrastructure/postgres-sequelize/models/PlatformRoles";
import { PlatformUserRoles } from "../../../Infrastructure/postgres-sequelize/models/PlatformUserRoles";
import { Users } from "../../../Infrastructure/postgres-sequelize/models/Users";
import type { UsersCreationAttributes } from "../../../Infrastructure/postgres-sequelize/models/Users";
import { CreateUserData } from "../types/createUserData.type";
import { StoreSessionParams } from "../types/sessionStoreParams.type";


export class CreateUserRepository {
  private readonly sessionTTL =
    Number(process.env.SESSION_TTL_SECONDS) || 60 * 60 * 24 * 7;

  private readonly sessionKeyPrefix = "session";

  constructor(
    private readonly redis: Redis,
    private readonly sequelize: Sequelize,
  ) {}
  async refCodeExists(
    refCode: string,
    transaction?: Transaction,
  ): Promise<boolean> {
    const count = await Users.count({
      where: { refCode },
      transaction,
    });

    return count > 0;
  }

  async createUser(
    data: CreateUserData,
    transaction: Transaction,
  ): Promise<Users> {
    return Users.create(
      {
        id: data.id,
        keycloakSubject: data.keycloakSubject,
        email: data.email,
        displayName: data.displayName,
        refCode: data.refCode,
        locationId: data.locationId,
        deletedAt: data.deletedAt,
      },
      { transaction },
    );
  }

  async findCustomerRoleId(transaction?: Transaction): Promise<string> {
    const role = await PlatformRoles.findOne({
      where: { name: "customer" },
      transaction,
    });

    if (!role) {
      throw new CustomerRoleNotFoundError();
    }

    return role.id;
  }

  async createUserRole(
    userId: string,
    roleId: string,
    transaction: Transaction,
  ): Promise<PlatformUserRoles> {
    const [userRole] = await PlatformUserRoles.findOrCreate({
      where: { userId, roleId },
      defaults: { userId, roleId },
      transaction,
    });

    return userRole;
  }

  async storeSession(params: StoreSessionParams): Promise<void>;
  async storeSession(
    sessionId: string,
    userId: string,
    permissions: string[],
    createdAt: number,
    authorizationVersion?: number,
  ): Promise<void>;
  async storeSession(
    paramsOrSessionId: StoreSessionParams | string,
    userId?: string,
    permissions?: string[],
    createdAt?: number,
    authorizationVersion?: number,
  ): Promise<void> {
    const params: StoreSessionParams =
      typeof paramsOrSessionId === "string"
        ? {
            sessionId: paramsOrSessionId,
            userId: userId as string,
            permissions: permissions as string[],
            createdAt: createdAt as number,
            authorizationVersion,
          }
        : paramsOrSessionId;

    const key = `${this.sessionKeyPrefix}:${params.sessionId}`;

    const value = JSON.stringify({
      userId: params.userId,
      permissions: params.permissions,
      createdAt: params.createdAt,
      authorizationVersion: params.authorizationVersion ?? 1,
    });

    const result = await this.redis.set(
      key,
      value,
      "EX",
      this.sessionTTL,
    );

    if (result !== "OK") {
      throw new Error("Unable to store session");
    }
  }
}
