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
}