import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import { Locations } from "../../../../../../src/Infrastructure/postgres-sequelize/models/Locations";
import { DeleteLocationsRepository } from "../../../../../../src/domains/locations/repositories/deleteLocations.repository";

const LOCATION_ID = "10000000-0000-4000-8000-000000000001";

describe("DeleteLocationsRepository", () => {
  let deleteLocationsRepository: DeleteLocationsRepository;
  let transaction: Transaction;

  beforeEach(() => {
    deleteLocationsRepository = new DeleteLocationsRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("hard deletes the location by id", async () => {
    const destroyMock = jest
      .spyOn(Locations, "destroy")
      .mockResolvedValue(1 as never);

    await deleteLocationsRepository.deleteLocation(
      LOCATION_ID,
      transaction,
    );

    expect(destroyMock).toHaveBeenCalledWith({
      where: { id: LOCATION_ID },
      transaction,
    });
  });

  it("returns true when a location row is deleted", async () => {
    jest.spyOn(Locations, "destroy").mockResolvedValue(1 as never);

    const result = await deleteLocationsRepository.deleteLocation(
      LOCATION_ID,
      transaction,
    );

    expect(result).toBe(true);
  });

  it("returns false when no location row is deleted", async () => {
    jest.spyOn(Locations, "destroy").mockResolvedValue(0 as never);

    const result = await deleteLocationsRepository.deleteLocation(
      LOCATION_ID,
      transaction,
    );

    expect(result).toBe(false);
  });

  it("passes the supplied transaction to the model operation", async () => {
    const destroyMock = jest
      .spyOn(Locations, "destroy")
      .mockResolvedValue(1 as never);

    await deleteLocationsRepository.deleteLocation(
      LOCATION_ID,
      transaction,
    );

    expect(destroyMock).toHaveBeenCalledWith(
      expect.objectContaining({ transaction }),
    );
  });

  it("does not soft delete or perform extra reads", async () => {
    const destroyMock = jest
      .spyOn(Locations, "destroy")
      .mockResolvedValue(1 as never);
    const updateMock = jest.spyOn(Locations, "update");
    const findOneMock = jest.spyOn(Locations, "findOne");

    await deleteLocationsRepository.deleteLocation(
      LOCATION_ID,
      transaction,
    );

    expect(destroyMock).toHaveBeenCalledTimes(1);
    expect(updateMock).not.toHaveBeenCalled();
    expect(findOneMock).not.toHaveBeenCalled();
  });

  it("propagates model/database errors", async () => {
    const databaseError = new Error("delete failed");
    jest
      .spyOn(Locations, "destroy")
      .mockRejectedValue(databaseError as never);

    const promise = deleteLocationsRepository.deleteLocation(
      LOCATION_ID,
      transaction,
    );

    await expect(promise).rejects.toBe(databaseError);
  });
});
