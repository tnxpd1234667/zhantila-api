import { Sequelize } from "sequelize";
import { PlatformRoles } from "../../../Infrastructure/postgres-sequelize/models";
import { PlatformUserRoles } from "../../../Infrastructure/postgres-sequelize/models";
import { PlatformPermissions } from "../../../Infrastructure/postgres-sequelize/models";
import { PlatformRolePermissions } from "../../../Infrastructure/postgres-sequelize/models";
import Redis from "ioredis";


export class GetPermissionRepository {
    constructor (private readonly redis: Redis){}

     async hasPermission(
        userId: string,
        permissionName: string
    ): Promise<boolean> {
        const userRole = await PlatformUserRoles.findOne({
            where: { userId },
            include: [
                {
                    model: PlatformRoles,
                    required: true,
                    include: [
                        {
                            model: PlatformPermissions,
                            where: { name: permissionName },
                            required: true
                        }
                    ]
                }
            ]
        });

        return !!userRole;
    }

    async findPermissionsBySessionId(sessionId: string): Promise<string[] | null> {
        const session = await this.redis.get(`session:${sessionId}`);

        if (!session) return null;

        const sessionData = JSON.parse(session);
        return sessionData.permissions;
    }
    
}