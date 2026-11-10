import type { Transaction } from "sequelize";
import { PlatformUserRoles } from "../../../Infrastructure/postgres-sequelize/models/PlatformUserRoles";
import { Users } from "../../../Infrastructure/postgres-sequelize/models/Users";

export class DeleteUserRepository {
  async deleteUser(
    userId: string,
    transaction: Transaction,
  ): Promise<boolean> {
    const [affectedCount] = await Users.update(
      { deletedAt: new Date() },
      {
        where: { id: userId },
        transaction,
      },
    );

    return affectedCount > 0;
  }

  async deleteUserRole(
    userId: string,
    roleId: string,
    transaction: Transaction,
  ): Promise<boolean> {
    const deletedCount = await PlatformUserRoles.destroy({
      where: { userId, roleId },
      transaction,
    });

    return deletedCount > 0;
  }
}
