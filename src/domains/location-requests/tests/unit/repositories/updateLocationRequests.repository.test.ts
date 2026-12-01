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
import { UpdateLocationRequestsRepository } from "../../../../../../src/domains/location-requests/repositories/updateLocationRequests.repository";
import type { UpdateLocationRequestRepositoryParams } from "../../../../../../src/domains/location-requests/types/updateLocationRequests.type";

const REQUEST_ID = "30000000-0000-4000-8000-000000000001";
const PARENT_ID = "10000000-0000-4000-8000-000000000002";
const USER_ID = "20000000-0000-4000-8000-000000000001";

function buildRecord(
  overrides: Partial<LocationRequestsAttributes> = {},
): LocationRequests {
  return {
    id: REQUEST_ID,
    requestedName: "Bole",
    requestedType: "district",
    parentLocationId: PARENT_ID,
    countryCode: "ET",
    latitude: null,
    longitude: null,
    status: "pending",
    requestedByUserId: USER_ID,
    createdAt: new Date("2026-11-17T00:00:00.000Z"),
    updatedAt: new Date("2026-11-17T00:01:00.000Z"),
    ...overrides,
  } as LocationRequests;
}

describe("UpdateLocationRequestsRepository", () => {
  let repository: UpdateLocationRequestsRepository;
  let transaction: Transaction;

  beforeEach(() => {
    repository = new UpdateLocationRequestsRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("updates only the supplied attributes using the request id and transaction", async () => {
    const updateMock = jest
      .spyOn(LocationRequests, "update")
      .mockResolvedValue([1, [buildRecord()]] as never);

    const payload: UpdateLocationRequestRepositoryParams = {
      requested_name: "New Bole",
      status: "confirmed",
    };

    const result = await repository.updateLocationRequest(
      REQUEST_ID,
      payload,
      transaction,
    );

    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(updateMock).toHaveBeenCalledWith(
      { requestedName: "New Bole", status: "confirmed" },
      {
        where: { id: REQUEST_ID },
        transaction,
        returning: true,
      },
    );
    expect(result).toEqual({
      id: REQUEST_ID,
      requested_name: "Bole",
      requested_type: "district",
      parent_location_id: PARENT_ID,
      country_code: "ET",
      latitude: null,
      longitude: null,
      status: "pending",
      requested_by_user_id: USER_ID,
      created_at: new Date("2026-11-17T00:00:00.000Z"),
      updated_at: new Date("2026-11-17T00:01:00.000Z"),
    });
  });

  it("maps every supplied attribute including nullable coordinates", async () => {
    const updateMock = jest
      .spyOn(LocationRequests, "update")
      .mockResolvedValue([
        1,
        [
          buildRecord({
            requestedType: "neighborhood",
            parentLocationId: null,
            countryCode: "KE",
            latitude: "9.032000",
            longitude: "38.746900",
          }),
        ],
      ] as never);

    await repository.updateLocationRequest(
      REQUEST_ID,
      {
        requested_type: "neighborhood",
        parent_location_id: null,
        country_code: "KE",
        latitude: 9.032,
        longitude: 38.7469,
      },
      transaction,
    );

    expect(updateMock).toHaveBeenCalledWith(
      {
        requestedType: "neighborhood",
        parentLocationId: null,
        countryCode: "KE",
        latitude: "9.032",
        longitude: "38.7469",
      },
      expect.objectContaining({ where: { id: REQUEST_ID }, transaction }),
    );
  });

  it("does not include omitted attributes in the update payload", async () => {
    const updateMock = jest
      .spyOn(LocationRequests, "update")
      .mockResolvedValue([1, [buildRecord()]] as never);

    await repository.updateLocationRequest(
      REQUEST_ID,
      { country_code: "ET" },
      transaction,
    );

    expect(updateMock.mock.calls[0][0]).toEqual({ countryCode: "ET" });
  });

  it("returns null when no record was updated", async () => {
    jest
      .spyOn(LocationRequests, "update")
      .mockResolvedValue([0, []] as never);

    const result = await repository.updateLocationRequest(
      REQUEST_ID,
      { requested_name: "New Bole" },
      transaction,
    );

    expect(result).toBeNull();
  });

  it("propagates database errors", async () => {
    const databaseError = new Error("update failed");
    jest.spyOn(LocationRequests, "update").mockRejectedValue(databaseError as never);

    const promise = repository.updateLocationRequest(
      REQUEST_ID,
      { requested_name: "New Bole" },
      transaction,
    );

    await expect(promise).rejects.toBe(databaseError);
  });
});
