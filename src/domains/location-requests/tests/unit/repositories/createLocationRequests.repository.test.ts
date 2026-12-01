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
  LocationRequests,
  type LocationRequestsAttributes,
} from "../../../../../../src/Infrastructure/postgres-sequelize/models/LocationRequests";
import { CreateLocationRequestsRepository } from "../../../../../../src/domains/location-requests/repositories/createLocationRequests.repository";
import type { CreateLocationRequestRepositoryParams } from "../../../../../../src/domains/location-requests/types/createLocationRequests.type";

const REQUEST_ID = "30000000-0000-4000-8000-000000000001";
const PARENT_ID = "10000000-0000-4000-8000-000000000002";
const USER_ID = "20000000-0000-4000-8000-000000000001";

function buildPayload(
  overrides: Partial<CreateLocationRequestRepositoryParams> = {},
): CreateLocationRequestRepositoryParams {
  return {
    requested_name: "Bole",
    requested_type: "district",
    parent_location_id: PARENT_ID,
    country_code: "ET",
    latitude: 9.032,
    longitude: 38.7469,
    status: "pending",
    requested_by_user_id: USER_ID,
    ...overrides,
  };
}

function buildRecord(
  overrides: Partial<LocationRequestsAttributes> = {},
): LocationRequests {
  return {
    id: REQUEST_ID,
    requestedName: "Bole",
    requestedType: "district",
    parentLocationId: PARENT_ID,
    countryCode: "ET",
    latitude: "9.032000",
    longitude: "38.746900",
    status: "pending",
    requestedByUserId: USER_ID,
    createdAt: new Date("2026-11-17T00:00:00.000Z"),
    updatedAt: new Date("2026-11-17T00:00:00.000Z"),
    ...overrides,
  } as LocationRequests;
}

describe("CreateLocationRequestsRepository", () => {
  let repository: CreateLocationRequestsRepository;
  let transaction: Transaction;

  beforeEach(() => {
    repository = new CreateLocationRequestsRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("creates the record with the mapped payload and required transaction", async () => {
    const createMock = jest
      .spyOn(LocationRequests, "create")
      .mockResolvedValue(buildRecord() as never);

    const result = await repository.createLocationRequest(
      buildPayload(),
      transaction,
    );

    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledWith(
      {
        requestedName: "Bole",
        requestedType: "district",
        parentLocationId: PARENT_ID,
        countryCode: "ET",
        latitude: "9.032",
        longitude: "38.7469",
        status: "pending",
        requestedByUserId: USER_ID,
      },
      { transaction },
    );
    expect(result).toEqual({
      id: REQUEST_ID,
      requested_name: "Bole",
      requested_type: "district",
      parent_location: PARENT_ID,
      country_code: "ET",
      latitude: 9.032,
      longitude: 38.7469,
      status: "pending",
      requested_by_user: USER_ID,
    });
  });

  it("stores nulls for omitted nullable and optional fields", async () => {
    const createMock = jest
      .spyOn(LocationRequests, "create")
      .mockResolvedValue(
        buildRecord({
          parentLocationId: null,
          latitude: null,
          longitude: null,
        }) as never,
      );

    const result = await repository.createLocationRequest(
      buildPayload({
        parent_location_id: undefined,
        latitude: undefined,
        longitude: undefined,
      }),
      transaction,
    );

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        parentLocationId: null,
        latitude: null,
        longitude: null,
      }),
      { transaction },
    );
    expect(result.parent_location).toBeNull();
    expect(result.latitude).toBeNull();
    expect(result.longitude).toBeNull();
  });

  it("preserves the service-supplied status", async () => {
    const createMock = jest
      .spyOn(LocationRequests, "create")
      .mockResolvedValue(
        buildRecord({ status: "confirmed" }) as never,
      );

    await repository.createLocationRequest(
      buildPayload({ status: "confirmed" }),
      transaction,
    );

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ status: "confirmed" }),
      { transaction },
    );
  });

  it("propagates database errors", async () => {
    const databaseError = new Error("insert failed");
    jest.spyOn(LocationRequests, "create").mockRejectedValue(databaseError as never);

    const promise = repository.createLocationRequest(
      buildPayload(),
      transaction,
    );

    await expect(promise).rejects.toBe(databaseError);
  });
});
