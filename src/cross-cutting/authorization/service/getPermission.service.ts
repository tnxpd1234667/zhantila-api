import { RoleNotFoundError } from "../errors/authorization.errors";
import { GetPermissionRepository } from "../repository/getPermission.repository";


export class GetPermissionService {
    constructor(
        private readonly getPermissionRepository: GetPermissionRepository,
    ){}

    async getPermission(userId: string, permissionName: string, sessionId?: string): Promise<boolean> {

        if (sessionId) {
            const getCachedPermission = 
                await this.getPermissionRepository.findPermissionsBySessionId(sessionId);
            
                if (getCachedPermission ) return getCachedPermission.includes(permissionName);
        }

        const getPermission = await this.getPermissionRepository.hasPermission(userId, permissionName);
        return getPermission
        
    }

    async checkRoleHierarchy(
        actorRoleId: string,
        newRoleId: string,
        targetUserRoleId: string,
    ): Promise<boolean> {
        const hierarchy = await this.getPermissionRepository.getRoleHierarchy(
            actorRoleId,
            newRoleId,
            targetUserRoleId,
        );

        if (!hierarchy) {
            throw new RoleNotFoundError();
        }

        if (hierarchy.newRoleWeight >= hierarchy.actorRoleWeight) {
            return false;
        }

        if (hierarchy.targetUserRoleWeight >= hierarchy.actorRoleWeight) {
            return false;
        }

        return true;
    }
}