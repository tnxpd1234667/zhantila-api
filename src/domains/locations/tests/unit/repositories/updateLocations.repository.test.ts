import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import {
  Locations,
  type LocationsAttributes,
} from "../../../../../../src/Infrastructure/postgres-sequelize/models/Locations";
import { UpdateLocationsRepository } from "../../../../../../src/domains/locations/repositories/updateLocations.repository";

const LOCATION_ID = "10000000-0000-4000-8000-000000000001";
const PARENT_ID = "10000000-0000-4000-8000-000000000002";

function buildLocation(
  overrides: Partial<LocationsAttributes> = {},
): Locations {
  return {
    id: LOCATION_ID,
    name: "Bole",
    type: "district",
    parentLocationId: PARENT_ID,
    countryCode: "ET",
    latitude: "9.032000",
    longitude: "38.746900",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-02T00:00:00.000Z"),
    ...overrides,
  } as unknown as Locations;
}

describe("UpdateLocationsRepository", () => {
  let updateLocationsRepository: UpdateLocationsRepository;
  let transaction: Transaction;

  beforeEach(() => {
    updateLocationsRepository = new UpdateLocationsRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("updates the location identified by the supplied id", async () => {
    const updateMock = jest
      .spyOn(Locations, "update")
      .mockResolvedValue([1, [buildLocation()]] as never);

    await updateLocationsRepository.updateLocation(
      LOCATION_ID,
      { name: "Bole Medhanialem" },
      transaction,
    );

    expect(updateMock).toHaveBeenCalledWith(
      { name: "Bole Medhanialem" },
      {
        where: { id: LOCATION_ID },
        transaction,
        returning: true,
      },
    );
  });

  it("maps only supplied fields to the model attributes", async () => {
    const updateMock = jest
      .spyOn(Locations, "update")
      .mockResolvedValue([1, [buildLocation()]] as never);

    await updateLocationsRepository.updateLocation(
      LOCATION_ID,
      {
        name: "Yeka",
        type: "neighborhood",
        parent_location_id: PARENT_ID,
        country_code: "KE",
        latitude: 9.01,
        longitude: 38.75,
      },
      transaction,
    );

    expect(updateMock).toHaveBeenCalledWith(
      {
        name: "Yeka",
        type: "neighborhood",
        parentLocationId: PARENT_ID,
        countryCode: "KE",
        latitude: "9.01",
        longitude: "38.75",
      },
      {
        where: { id: LOCATION_ID },
        transaction,
        returning: true,
      },
    );
  });

  it("does not include omitted fields in the update", async () => {
    const updateMock = jest
      .spyOn(Locations, "update")
      .mockResolvedValue([1, [buildLocation()]] as never);

    await updateLocationsRepository.updateLocation(
      LOCATION_ID,
      { country_code: "KE" },
      transaction,
    );

    expect(updateMock).toHaveBeenCalledWith(
      { countryCode: "KE" },
      expect.objectContaining({ where: { id: LOCATION_ID } }),
    );
  });

  it("clears explicitly supplied nullable values", async () => {
    const updateMock = jest
      .spyOn(Locations, "update")
      .mockResolvedValue([1, [buildLocation()]] as never);

    await updateLocationsRepository.updateLocation(
      LOCATION_ID,
      {
        parent_location_id: null,
        latitude: null,
        longitude: null,
      },
      transaction,
    );

    expect(updateMock).toHaveBeenCalledWith(
      {
        parentLocationId: null,
        latitude: null,
        longitude: null,
      },
      expect.objectContaining({ where: { id: LOCATION_ID } }),
    );
  });

  it("returns the updated location response contract", async () => {
    const updatedAt = new Date("2026-01-03T00:00:00.000Z");
    jest
      .spyOn(Locations, "update")
      .mockResolvedValue([1, [buildLocation({ updatedAt })]] as never);

    const result = await updateLocationsRepository.updateLocation(
      LOCATION_ID,
      { name: "Bole" },
      transaction,
    );

    expect(result).toEqual({
      id: LOCATION_ID,
      name: "Bole",
      type: "district",
      parent_location_id: PARENT_ID,
      country_code: "ET",
      latitude: 9.032,
      longitude: 38.7469,
      created_at: new Date("2026-01-01T00:00:00.000Z"),
      updated_at: updatedAt,
    });
  });

  it("returns null coordinates when the updated row has none", async () => {
    jest.spyOn(Locations, "update").mockResolvedValue([
      1,
      [buildLocation({ latitude: null, longitude: null })],
    ] as never);

    const result = await updateLocationsRepository.updateLocation(
      LOCATION_ID,
      { name: "Bole" },
      transaction,
    );

    expect(result?.latitude).toBeNull();
    expect(result?.longitude).toBeNull();
  });

  it("returns null when no location row is updated", async () => {
    jest.spyOn(Locations, "update").mockResolvedValue([0, []] as never);

    const result = await updateLocationsRepository.updateLocation(
      LOCATION_ID,
      { name: "Bole" },
      transaction,
    );

    expect(result).toBeNull();
  });

  it("returns null when the model returns no updated record", async () => {
    jest.spyOn(Locations, "update").mockResolvedValue([1, []] as never);

    const result = await updateLocationsRepository.updateLocation(
      LOCATION_ID,
      { name: "Bole" },
      transaction,
    );

    expect(result).toBeNull();
  });

  it("does not perform an update for an empty payload", async () => {
    const updateMock = jest.spyOn(Locations, "update");

    const result = await updateLocationsRepository.updateLocation(
      LOCATION_ID,
      {},
      transaction,
    );

    expect(result).toBeNull();
    expect(updateMock).not.toHaveBeenCalled();
  });

  it("passes the supplied transaction and performs no extra reads", async () => {
    const updateMock = jest
      .spyOn(Locations, "update")
      .mockResolvedValue([1, [buildLocation()]] as never);
    const findOneMock = jest.spyOn(Locations, "findOne");
    const findByPkMock = jest.spyOn(Locations, "findByPk");

    await updateLocationsRepository.updateLocation(
      LOCATION_ID,
      { name: "Bole" },
      transaction,
    );

    expect(updateMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ transaction, returning: true }),
    );
    expect(findOneMock).not.toHaveBeenCalled();
    expect(findByPkMock).not.toHaveBeenCalled();
  });

  it("propagates model/database errors", async () => {
    const databaseError = new Error("update failed");
    jest.spyOn(Locations, "update").mockRejectedValue(databaseError as never);

    const promise = updateLocationsRepository.updateLocation(
      LOCATION_ID,
      { name: "Bole" },
      transaction,
    );

    await expect(promise).rejects.toBe(databaseError);
  });

});
