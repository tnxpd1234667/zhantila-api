import type { Transaction } from "sequelize";
import { LocationRequests } from "../../../Infrastructure/postgres-sequelize/models/LocationRequests";

export class DeleteLocationRequestsRepository {
  async deleteLocationRequest(
    locationRequestId: string,
    transaction: Transaction,
  ): Promise<boolean> {
    const affectedCount = await LocationRequests.destroy({
      where: { id: locationRequestId },
      transaction,
    });

    return affectedCount > 0;
  }
}
