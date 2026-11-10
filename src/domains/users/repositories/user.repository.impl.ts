import type { UserRepository } from "./user.repository";
import { Users } from "../../../Infrastructure/postgres-sequelize/models/Users";
import { Sequelize, Transaction } from "sequelize";
import { PlatformPermissions, PlatformRoles, PlatformUserRoles, PlatformRolePermissions } from "../../../Infrastructure/postgres-sequelize/models";
import logger from "../../../cross-cutting/logging/application-logging/logger";
import { RoleNotFoundError } from "../../../cross-cutting/authorization/errors/authorization.errors";
import { UserRoleAssignmentNotFoundError } from "../errors/user.errors";


export class UserRepositoryImpl implements UserRepository {
    constructor(private readonly sequelize: Sequelize){}

    async findByKeycloakSubject(
        keycloakSubject: string,
        transaction?: Transaction,
      ): Promise<Users | null> {
        return Users.findOne({
          where: { keycloakSubject },
          transaction,
        });
    }

    async getUserPermissions(
      userId: string,
      transaction?: Transaction,
    ): Promise<string[]> {
        const rows = await PlatformUserRoles.findAll({
        where: { userId },
        include: [
            {
                model: PlatformRoles,
                as: "role",
                required: true,
                include: [
                    {
                        model: PlatformRolePermissions,
                        as: "rolePermissions",
                        required: true,
                        include: [
                            {
                                model: PlatformPermissions,
                                as: "permission",
                                attributes: ["name"],
                                required: true,
                            },
                        ],
                    },
                ],
            },
        ],
        transaction,
    });

    
    const permissions: string[] = [
          ...new Set(
              rows
                  .flatMap(
                      (userRole) =>
                          userRole.role?.rolePermissions?.map(
                              (rolePermission) => rolePermission.permission?.name
                          ) ?? []
                  )
                  .filter((name): name is string => name !== undefined)
          ),
      ].sort();

    return permissions;
  }

  async getRoleId(
    roleName: string,
    transaction?: Transaction,
  ): Promise<string> {
    const role = await PlatformRoles.findOne({
      where: { name: roleName },
      transaction,
    });

    if (!role) {
      throw new RoleNotFoundError(
        `The platform role "${roleName}" was not found.`,
      );
    }

    return role.id;
  }

  async getUserRole(
    userId: string,
    roleId: string,
    transaction?: Transaction,
  ): Promise<string> {
    const userRole = await PlatformUserRoles.findOne({
      where: { userId, roleId },
      transaction,
    });

    if (!userRole) {
      throw new UserRoleAssignmentNotFoundError();
    }

    return userRole.id;
  }

  async getUserPlatformRoleId(
    userId: string,
    transaction?: Transaction,
  ): Promise<string> {
    const userRole = await PlatformUserRoles.findOne({
      where: { userId },
      transaction,
    });

    if (!userRole) {
      throw new UserRoleAssignmentNotFoundError();
    }

    return userRole.roleId;
  }
}