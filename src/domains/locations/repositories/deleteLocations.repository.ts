import type { Transaction } from "sequelize";
import { Locations } from "../../../Infrastructure/postgres-sequelize/models/Locations";

export class DeleteLocationsRepository {
  async deleteLocation(
    locationId: string,
    transaction: Transaction,
  ): Promise<boolean> {
    const affectedCount = await Locations.destroy({
      where: { id: locationId },
      transaction,
    });

    return affectedCount > 0;
  }
}
