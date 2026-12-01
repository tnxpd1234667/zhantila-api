import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import { Op, type Transaction } from "sequelize";
import {
  LocationRequests,
  type LocationRequestsAttributes,
} from "../../../../../../src/Infrastructure/postgres-sequelize/models/LocationRequests";
import { GetLocationRequestsRepository } from "../../../../../../src/domains/location-requests/repositories/getLocationRequests.repository";
import type { GetAllLocationRequestsParams } from "../../../../../../src/domains/location-requests/types/getLocationRequests.type";

const REQUEST_ID = "30000000-0000-4000-8000-000000000001";
const PARENT_ID = "10000000-0000-4000-8000-000000000002";
const USER_ID = "20000000-0000-4000-8000-000000000001";

function buildParams(
  overrides: Partial<GetAllLocationRequestsParams> = {},
): GetAllLocationRequestsParams {
  return {
    limit: 10,
    page: 1,
    order: "desc",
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
    updatedAt: new Date("2026-11-17T00:01:00.000Z"),
    ...overrides,
  } as LocationRequests;
}

describe("GetLocationRequestsRepository", () => {
  let repository: GetLocationRequestsRepository;
  let transaction: Transaction;

  beforeEach(() => {
    repository = new GetLocationRequestsRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("getAllLocationRequests", () => {
    it("applies required pagination and descending creation-date ordering", async () => {
      const findAndCountMock = jest
        .spyOn(LocationRequests, "findAndCountAll")
        .mockResolvedValue({ count: 0, rows: [] } as never);

      await repository.getAllLocationRequests(
        buildParams({ limit: 25, page: 3, order: "desc" }),
      );

      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
          order: [["createdAt", "desc"]],
          limit: 25,
          offset: 50,
          transaction: undefined,
        }),
      );
    });

    it("supports ascending creation-date ordering", async () => {
      const findAndCountMock = jest
        .spyOn(LocationRequests, "findAndCountAll")
        .mockResolvedValue({ count: 0, rows: [] } as never);

      await repository.getAllLocationRequests(buildParams({ order: "asc" }));

      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({ order: [["createdAt", "asc"]] }),
      );
    });

    it("searches by requested name using a case-insensitive match", async () => {
      const findAndCountMock = jest
        .spyOn(LocationRequests, "findAndCountAll")
        .mockResolvedValue({ count: 0, rows: [] } as never);

      await repository.getAllLocationRequests(
        buildParams({ search: "Bole" }),
      );

      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { requestedName: { [Op.iLike]: "%Bole%" } },
        }),
      );
    });

    it.each([
      ["requested_type", { requested_type: "district" as const }, { requestedType: "district" }],
      ["parent_location_id", { parent_location_id: PARENT_ID }, { parentLocationId: PARENT_ID }],
      ["requested_by_user_id", { requested_by_user_id: USER_ID }, { requestedByUserId: USER_ID }],
      ["status", { status: "confirmed" as const }, { status: "confirmed" }],
      ["country_code", { country_code: "ET" }, { countryCode: "ET" }],
    ])("applies the %s filter independently", async (_name, override, expectedWhere) => {
      const findAndCountMock = jest
        .spyOn(LocationRequests, "findAndCountAll")
        .mockResolvedValue({ count: 0, rows: [] } as never);

      await repository.getAllLocationRequests(buildParams(override));

      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({ where: expectedWhere }),
      );
    });

    it("combines filters, search, ordering, and pagination", async () => {
      const findAndCountMock = jest
        .spyOn(LocationRequests, "findAndCountAll")
        .mockResolvedValue({ count: 0, rows: [] } as never);

      await repository.getAllLocationRequests(
        buildParams({
          limit: 5,
          page: 2,
          order: "asc",
          search: "Bole",
          requested_type: "district",
          parent_location_id: PARENT_ID,
          requested_by_user_id: USER_ID,
          status: "pending",
          country_code: "ET",
        }),
      );

      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            requestedName: { [Op.iLike]: "%Bole%" },
            requestedType: "district",
            parentLocationId: PARENT_ID,
            requestedByUserId: USER_ID,
            status: "pending",
            countryCode: "ET",
          },
          order: [["createdAt", "asc"]],
          limit: 5,
          offset: 5,
          transaction: undefined,
        }),
      );
    });

    it("returns raw records with ids instead of enriched relationships and correct metadata", async () => {
      jest
        .spyOn(LocationRequests, "findAndCountAll")
        .mockResolvedValue({ count: 1, rows: [buildRecord()] } as never);

      const result = await repository.getAllLocationRequests(buildParams());

      expect(result).toEqual({
        data: [
          {
            id: REQUEST_ID,
            requested_name: "Bole",
            requested_type: "district",
            parent_location_id: PARENT_ID,
            country_code: "ET",
            latitude: 9.032,
            longitude: 38.7469,
            status: "pending",
            requested_by_user_id: USER_ID,
            created_at: new Date("2026-11-17T00:00:00.000Z"),
            updated_at: new Date("2026-11-17T00:01:00.000Z"),
          },
        ],
        meta: { page: 1, limit: 10, total: 1 },
      });
    });

    it("returns an empty array with correct metadata when no records match", async () => {
      jest
        .spyOn(LocationRequests, "findAndCountAll")
        .mockResolvedValue({ count: 0, rows: [] } as never);

      const result = await repository.getAllLocationRequests(
        buildParams({ limit: 20, page: 4 }),
      );

      expect(result).toEqual({
        data: [],
        meta: { page: 4, limit: 20, total: 0 },
      });
    });

    it("does not join or include cross-domain models", async () => {
      const findAndCountMock = jest
        .spyOn(LocationRequests, "findAndCountAll")
        .mockResolvedValue({ count: 0, rows: [] } as never);

      await repository.getAllLocationRequests(buildParams());

      expect(findAndCountMock.mock.calls[0][0]).not.toHaveProperty("include");
    });

    it("passes the supplied transaction", async () => {
      const findAndCountMock = jest
        .spyOn(LocationRequests, "findAndCountAll")
        .mockResolvedValue({ count: 0, rows: [] } as never);

      await repository.getAllLocationRequests(buildParams(), transaction);

      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction }),
      );
    });

    it("propagates database errors", async () => {
      const databaseError = new Error("select failed");
      jest
        .spyOn(LocationRequests, "findAndCountAll")
        .mockRejectedValue(databaseError as never);

      const promise = repository.getAllLocationRequests(buildParams());

      await expect(promise).rejects.toBe(databaseError);
    });
  });

  describe("getOneLocationRequest", () => {
    it("selects the record by its id and returns the raw record", async () => {
      const findByPkMock = jest
        .spyOn(LocationRequests, "findByPk")
        .mockResolvedValue(buildRecord() as never);

      const result = await repository.getOneLocationRequest(REQUEST_ID);

      expect(findByPkMock).toHaveBeenCalledWith(REQUEST_ID, {
        transaction: undefined,
      });
      expect(result).toEqual({
        id: REQUEST_ID,
        requested_name: "Bole",
        requested_type: "district",
        parent_location_id: PARENT_ID,
        country_code: "ET",
        latitude: 9.032,
        longitude: 38.7469,
        status: "pending",
        requested_by_user_id: USER_ID,
        created_at: new Date("2026-11-17T00:00:00.000Z"),
        updated_at: new Date("2026-11-17T00:01:00.000Z"),
      });
    });

    it("returns null for a missing record", async () => {
      jest
        .spyOn(LocationRequests, "findByPk")
        .mockResolvedValue(null as never);

      const result = await repository.getOneLocationRequest(REQUEST_ID);

      expect(result).toBeNull();
    });

    it("does not join or include cross-domain models", async () => {
      const findByPkMock = jest
        .spyOn(LocationRequests, "findByPk")
        .mockResolvedValue(buildRecord() as never);

      await repository.getOneLocationRequest(REQUEST_ID);

      expect(findByPkMock.mock.calls[0][1]).not.toHaveProperty("include");
    });

    it("passes the supplied transaction", async () => {
      const findByPkMock = jest
        .spyOn(LocationRequests, "findByPk")
        .mockResolvedValue(buildRecord() as never);

      await repository.getOneLocationRequest(REQUEST_ID, transaction);

      expect(findByPkMock).toHaveBeenCalledWith(REQUEST_ID, { transaction });
    });

    it("propagates database errors", async () => {
      const databaseError = new Error("select failed");
      jest
        .spyOn(LocationRequests, "findByPk")
        .mockRejectedValue(databaseError as never);

      const promise = repository.getOneLocationRequest(REQUEST_ID);

      await expect(promise).rejects.toBe(databaseError);
    });
  });
});
