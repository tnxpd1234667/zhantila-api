import { Op } from "sequelize";
import { PlatformRoles } from "../../../Infrastructure/postgres-sequelize/models";
import { PlatformUserRoles } from "../../../Infrastructure/postgres-sequelize/models";
import { PlatformPermissions } from "../../../Infrastructure/postgres-sequelize/models";
import { PlatformRolePermissions } from "../../../Infrastructure/postgres-sequelize/models";
import Redis from "ioredis";

export interface RoleHierarchyWeights {
    actorRoleWeight: number;
    newRoleWeight: number;
    targetUserRoleWeight: number;
}

export class GetPermissionRepository {
    constructor(private readonly redis: Redis) { }

    async hasPermission(
        userId: string,
        permissionName: string
    ): Promise<boolean> {
        const userRole = await PlatformUserRoles.findOne({
            where: { userId },
            attributes: ["id"],
            subQuery: false,
            include: [
                {
                    model: PlatformRoles,
                    as: "role",
                    attributes: ["id"],
                    required: true,
                    include: [
                        {
                            model: PlatformRolePermissions,
                            as: "rolePermissions",
                            attributes: ["id"],
                            required: true,
                            include: [
                                {
                                    model: PlatformPermissions,
                                    as: "permission",
                                    attributes: ["id"],
                                    where: { name: permissionName },
                                    required: true,
                                },
                            ],
                        },
                    ],
                },
            ],
        });

        return !!userRole;
    }

    async findPermissionsBySessionId(sessionId: string): Promise<string[] | null> {
        const session = await this.redis.get(`session:${sessionId}`);

        if (!session) return null;

        const sessionData = JSON.parse(session);
        return sessionData.permissions;
    }

    async getRoleHierarchy(
        actorRoleId: string,
        newRoleId: string,
        targetUserRoleId: string,
    ): Promise<RoleHierarchyWeights | null> {
        const roleIds = [
            ...new Set([actorRoleId, newRoleId, targetUserRoleId]),
        ];

        const roles = await PlatformRoles.findAll({
            where: { id: { [Op.in]: roleIds } },
            attributes: ["id", "weight"],
        });

        const weightsByRoleId = new Map(
            roles.map((role) => [role.id, role.weight]),
        );

        const actorRoleWeight = weightsByRoleId.get(actorRoleId);
        const newRoleWeight = weightsByRoleId.get(newRoleId);
        const targetUserRoleWeight = weightsByRoleId.get(targetUserRoleId);

        if (
            actorRoleWeight === undefined ||
            newRoleWeight === undefined ||
            targetUserRoleWeight === undefined
        ) {
            return null;
        }

        return {
            actorRoleWeight,
            newRoleWeight,
            targetUserRoleWeight,
        };
    }

}