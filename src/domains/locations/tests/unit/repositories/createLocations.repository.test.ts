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
import { CreateLocationsRepository } from "../../../../../../src/domains/locations/repositories/createLocations.repository";
import type { CreateLocationRepositoryParams } from "../../../../../../src/domains/locations/types/createLocations.type";

const LOCATION_ID = "10000000-0000-4000-8000-000000000001";
const PARENT_ID = "10000000-0000-4000-8000-000000000002";

function buildParams(
  overrides: Partial<CreateLocationRepositoryParams> = {},
): CreateLocationRepositoryParams {
  return {
    id: LOCATION_ID,
    name: "Ethiopia",
    type: "country",
    countryCode: "ET",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

function buildModel(
  overrides: Partial<{
    id: string;
    name: string;
    type: string;
    parentLocationId: string | null;
    countryCode: string;
    latitude: string | null;
    longitude: string | null;
    createdAt: Date;
    updatedAt: Date;
  }> = {},
) {
  return {
    id: LOCATION_ID,
    name: "Ethiopia",
    type: "country",
    parentLocationId: null,
    countryCode: "ET",
    latitude: null,
    longitude: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  } as unknown as Locations;
}

describe("CreateLocationsRepository", () => {
  let createLocationsRepository: CreateLocationsRepository;
  let transaction: Transaction;

  beforeEach(() => {
    createLocationsRepository = new CreateLocationsRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("creates a location and returns the response contract", async () => {
    const createMock = jest
      .spyOn(Locations, "create")
      .mockResolvedValue(buildModel() as never);

    const result = await createLocationsRepository.createLocation(
      buildParams(),
      transaction,
    );

    expect(result).toEqual({
      id: LOCATION_ID,
      name: "Ethiopia",
      type: "country",
      parent_location_id: null,
      country_code: "ET",
      latitude: null,
      longitude: null,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-01T00:00:00.000Z",
    });
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledWith(
      {
        id: LOCATION_ID,
        name: "Ethiopia",
        type: "country",
        parentLocationId: null,
        countryCode: "ET",
        latitude: null,
        longitude: null,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
      { transaction },
    );
  });

  it("maps optional parent and coordinates", async () => {
    const createMock = jest
      .spyOn(Locations, "create")
      .mockResolvedValue(
        buildModel({
          type: "district",
          parentLocationId: PARENT_ID,
          latitude: "9.032000",
          longitude: "38.746900",
        }) as never,
      );

    const result = await createLocationsRepository.createLocation(
      buildParams({
        type: "district",
        parentLocationId: PARENT_ID,
        latitude: 9.032,
        longitude: 38.7469,
      }),
      transaction,
    );

    expect(result.parent_location_id).toBe(PARENT_ID);
    expect(result.latitude).toBe("9.032000");
    expect(result.longitude).toBe("38.746900");
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        parentLocationId: PARENT_ID,
        latitude: "9.032",
        longitude: "38.7469",
      }),
      { transaction },
    );
  });

  it("preserves null coordinates when omitted", async () => {
    const createMock = jest
      .spyOn(Locations, "create")
      .mockResolvedValue(buildModel() as never);

    await createLocationsRepository.createLocation(
      buildParams(),
      transaction,
    );

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ latitude: null, longitude: null }),
      { transaction },
    );
  });

  it("passes the supplied transaction", async () => {
    const createMock = jest
      .spyOn(Locations, "create")
      .mockResolvedValue(buildModel() as never);

    await createLocationsRepository.createLocation(
      buildParams(),
      transaction,
    );

    expect(createMock.mock.calls[0][1]).toEqual({ transaction });
  });

  it("performs no additional database operations", async () => {
    const createMock = jest
      .spyOn(Locations, "create")
      .mockResolvedValue(buildModel() as never);
    const findOneMock = jest.spyOn(Locations, "findOne");
    const findAllMock = jest.spyOn(Locations, "findAll");

    await createLocationsRepository.createLocation(
      buildParams(),
      transaction,
    );

    expect(createMock).toHaveBeenCalledTimes(1);
    expect(findOneMock).not.toHaveBeenCalled();
    expect(findAllMock).not.toHaveBeenCalled();
  });

  it("propagates database errors", async () => {
    const databaseError = new Error("insert failed");
    jest.spyOn(Locations, "create").mockRejectedValue(databaseError as never);

    const promise = createLocationsRepository.createLocation(
      buildParams(),
      transaction,
    );

    await expect(promise).rejects.toBe(databaseError);
  });
});
