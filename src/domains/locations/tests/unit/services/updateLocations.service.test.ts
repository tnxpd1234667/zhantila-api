import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { GetPermissionService } from "../../../../../../src/cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../../../../src/cross-cutting/error_handling/application-error";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../../../../../src/domains/users/errors/user.errors";
import {
  InvalidLocationHierarchyError,
  LocationCountryCodeMismatchError,
  LocationNotFoundError,
  LocationUpdateError,
} from "../../../../../../src/domains/locations/errors/location.errors";
import { UpdateLocationsRepository } from "../../../../../../src/domains/locations/repositories/updateLocations.repository";
import { updateLocationSchema } from "../../../../../../src/domains/locations/request-schemas/updateLocations.schema";
import type { GetLocationSchema } from "../../../../../../src/domains/locations/response-schemas/getLocations.schema";
import type { UpdateLocationResponse } from "../../../../../../src/domains/locations/response-schemas/updateLocations.schema";
import type { GetLocationsService } from "../../../../../../src/domains/locations/services/getLocations.service";
import { UpdateLocationsService } from "../../../../../../src/domains/locations/services/updateLocations.service";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const LOCATION_ID = "10000000-0000-4000-8000-000000000002";
const COUNTRY_ID = "10000000-0000-4000-8000-000000000003";
const DISTRICT_ID = "10000000-0000-4000-8000-000000000004";
const ANCESTOR_ID = "10000000-0000-4000-8000-000000000005";

function buildExisting(
  overrides: Partial<GetLocationSchema> = {},
): GetLocationSchema {
  return {
    id: LOCATION_ID,
    name: "Bole",
    type: "district",
    country_code: "ET",
    latitude: 9.032,
    longitude: 38.7469,
    parent_location: { id: COUNTRY_ID, name: "Ethiopia" },
    ...overrides,
  };
}

function buildParent(
  overrides: Partial<GetLocationSchema> = {},
): GetLocationSchema {
  return {
    id: COUNTRY_ID,
    name: "Ethiopia",
    type: "country",
    country_code: "ET",
    latitude: null,
    longitude: null,
    parent_location: null,
    ...overrides,
  };
}

function buildUpdated(
  overrides: Partial<UpdateLocationResponse> = {},
): UpdateLocationResponse {
  return {
    id: LOCATION_ID,
    name: "Bole",
    type: "district",
    parent_location_id: COUNTRY_ID,
    country_code: "ET",
    latitude: 9.032,
    longitude: 38.7469,
    created_at: new Date("2026-01-01T00:00:00.000Z"),
    updated_at: new Date("2026-01-03T00:00:00.000Z"),
    ...overrides,
  };
}

describe("UpdateLocationsService", () => {
  let updateLocationsService: UpdateLocationsService;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let getLocationsService: jest.Mocked<GetLocationsService>;
  let updateLocationsRepository: jest.Mocked<UpdateLocationsRepository>;
  let sequelize: {
    transaction: jest.MockedFunction<() => Promise<Transaction>>;
  };
  let transaction: Transaction;
  let commitMock: jest.MockedFunction<() => Promise<void>>;
  let rollbackMock: jest.MockedFunction<() => Promise<void>>;

  beforeEach(() => {
    commitMock = jest.fn<() => Promise<void>>();
    commitMock.mockResolvedValue(undefined);
    rollbackMock = jest.fn<() => Promise<void>>();
    rollbackMock.mockResolvedValue(undefined);

    transaction = {
      commit: commitMock,
      rollback: rollbackMock,
    } as unknown as Transaction;

    const transactionMock = jest.fn<() => Promise<Transaction>>();
    transactionMock.mockResolvedValue(transaction);

    sequelize = { transaction: transactionMock };

    getPermissionService = {
      getPermission: jest.fn(),
      checkRoleHierarchy: jest.fn(),
    } as unknown as jest.Mocked<GetPermissionService>;

    getLocationsService = {
      getAllLocations: jest.fn(),
      getOneLocation: jest.fn(),
    } as unknown as jest.Mocked<GetLocationsService>;

    updateLocationsRepository = {
      updateLocation: jest.fn(),
    } as unknown as jest.Mocked<UpdateLocationsRepository>;

    updateLocationsService = new UpdateLocationsService(
      getPermissionService,
      getLocationsService,
      updateLocationsRepository,
      sequelize as unknown as Sequelize,
    );

    getPermissionService.getPermission.mockResolvedValue(true);
    updateLocationsRepository.updateLocation.mockResolvedValue(buildUpdated());
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("authorization", () => {
    it("checks location.update before any transaction or lookup work", async () => {
      await updateLocationsService.updateLocation(USER_ID, LOCATION_ID, {
        name: "Renamed",
      });

      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "location.update",
      );
    });

    it("throws UnauthorizedError when userId is missing", async () => {
      const promise = updateLocationsService.updateLocation(
        "",
        LOCATION_ID,
        { name: "Renamed" },
      );

      await expect(promise).rejects.toBeInstanceOf(UnauthorizedError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(updateLocationsRepository.updateLocation).not.toHaveBeenCalled();
    });

    it("throws ForbiddenError and stops when permission is denied", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        { name: "Renamed" },
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(getLocationsService.getOneLocation).not.toHaveBeenCalled();
      expect(updateLocationsRepository.updateLocation).not.toHaveBeenCalled();
    });

    it("preserves permission service failures", async () => {
      const permissionError = new Error("permission store unavailable");
      getPermissionService.getPermission.mockRejectedValue(permissionError);

      const promise = updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        { name: "Renamed" },
      );

      await expect(promise).rejects.toBe(permissionError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(updateLocationsRepository.updateLocation).not.toHaveBeenCalled();
    });
  });

  describe("hierarchy validation", () => {
    it("does not look up related locations for a name-only update", async () => {
      await updateLocationsService.updateLocation(USER_ID, LOCATION_ID, {
        name: "Renamed",
      });

      expect(getLocationsService.getOneLocation).not.toHaveBeenCalled();
      expect(updateLocationsRepository.updateLocation).toHaveBeenCalledWith(
        LOCATION_ID,
        { name: "Renamed" },
        transaction,
      );
    });

    it("does not look up related locations for a country-code-only update", async () => {
      await updateLocationsService.updateLocation(USER_ID, LOCATION_ID, {
        country_code: "KE",
      });

      expect(getLocationsService.getOneLocation).not.toHaveBeenCalled();
      expect(updateLocationsRepository.updateLocation).toHaveBeenCalledWith(
        LOCATION_ID,
        { country_code: "KE" },
        transaction,
      );
    });

    it("rejects a location assigning itself as its parent before opening a transaction", async () => {
      const promise = updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        {
          parent_location_id: LOCATION_ID,
          type: "district",
          country_code: "ET",
        },
      );

      await expect(promise).rejects.toBeInstanceOf(
        InvalidLocationHierarchyError,
      );
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(getLocationsService.getOneLocation).not.toHaveBeenCalled();
      expect(updateLocationsRepository.updateLocation).not.toHaveBeenCalled();
    });

    it("looks up the supplied parent inside the active transaction", async () => {
      getLocationsService.getOneLocation.mockResolvedValue(buildParent());

      await updateLocationsService.updateLocation(USER_ID, LOCATION_ID, {
        parent_location_id: COUNTRY_ID,
        type: "district",
        country_code: "ET",
      });

      expect(getLocationsService.getOneLocation).toHaveBeenCalledWith(
        COUNTRY_ID,
        transaction,
      );
    });

    it("throws LocationNotFoundError when the supplied parent does not exist", async () => {
      getLocationsService.getOneLocation.mockResolvedValue(null);

      const promise = updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        {
          parent_location_id: COUNTRY_ID,
          type: "district",
          country_code: "ET",
        },
      );

      await expect(promise).rejects.toBeInstanceOf(LocationNotFoundError);
      expect(updateLocationsRepository.updateLocation).not.toHaveBeenCalled();
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("rejects a direct descendant as parent", async () => {
      getLocationsService.getOneLocation.mockResolvedValue(
        buildParent({
          id: DISTRICT_ID,
          type: "district",
          parent_location: { id: LOCATION_ID, name: "Bole" },
        }),
      );

      const promise = updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        {
          parent_location_id: DISTRICT_ID,
          type: "district",
          country_code: "ET",
        },
      );

      await expect(promise).rejects.toBeInstanceOf(
        InvalidLocationHierarchyError,
      );
      expect(updateLocationsRepository.updateLocation).not.toHaveBeenCalled();
    });

    it("rejects a deeper descendant as parent", async () => {
      const parent = buildParent({
        id: DISTRICT_ID,
        type: "district",
        parent_location: { id: ANCESTOR_ID, name: "Ancestor" },
      });
      const ancestor = buildParent({
        id: ANCESTOR_ID,
        type: "country",
        parent_location: { id: LOCATION_ID, name: "Bole" },
      });

      getLocationsService.getOneLocation.mockImplementation(
        async (locationId) =>
          locationId === DISTRICT_ID
            ? parent
            : locationId === ANCESTOR_ID
              ? ancestor
              : null,
      );

      const promise = updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        {
          parent_location_id: DISTRICT_ID,
          type: "district",
          country_code: "ET",
        },
      );

      await expect(promise).rejects.toBeInstanceOf(
        InvalidLocationHierarchyError,
      );
      expect(updateLocationsRepository.updateLocation).not.toHaveBeenCalled();
    });

    it("uses the existing country code when the payload omits it", async () => {
      getLocationsService.getOneLocation.mockImplementation(
        async (locationId) =>
          locationId === COUNTRY_ID
            ? buildParent({ country_code: "ET" })
            : buildExisting({ country_code: "ET" }),
      );

      await updateLocationsService.updateLocation(USER_ID, LOCATION_ID, {
        parent_location_id: COUNTRY_ID,
        type: "district",
      });

      expect(getLocationsService.getOneLocation).toHaveBeenCalledWith(
        LOCATION_ID,
        transaction,
      );
      expect(updateLocationsRepository.updateLocation).toHaveBeenCalledTimes(1);
    });

    it("throws a country-code mismatch when the effective country code differs from the parent", async () => {
      getLocationsService.getOneLocation.mockImplementation(
        async (locationId) =>
          locationId === COUNTRY_ID
            ? buildParent({ country_code: "KE" })
            : buildExisting({ country_code: "ET" }),
      );

      const promise = updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        {
          parent_location_id: COUNTRY_ID,
          type: "district",
        },
      );

      await expect(promise).rejects.toBeInstanceOf(
        LocationCountryCodeMismatchError,
      );
      expect(updateLocationsRepository.updateLocation).not.toHaveBeenCalled();
    });

    it("rejects an invalid parent-child type combination", async () => {
      getLocationsService.getOneLocation.mockResolvedValue(
        buildParent({ type: "district" }),
      );

      const promise = updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        {
          parent_location_id: DISTRICT_ID,
          type: "district",
          country_code: "ET",
        },
      );

      await expect(promise).rejects.toBeInstanceOf(
        InvalidLocationHierarchyError,
      );
      expect(updateLocationsRepository.updateLocation).not.toHaveBeenCalled();
    });

    it("rejects giving a country location a parent", async () => {
      getLocationsService.getOneLocation.mockResolvedValue(buildParent());

      const promise = updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        {
          parent_location_id: COUNTRY_ID,
          type: "country",
          country_code: "ET",
        },
      );

      await expect(promise).rejects.toBeInstanceOf(
        InvalidLocationHierarchyError,
      );
      expect(updateLocationsRepository.updateLocation).not.toHaveBeenCalled();
    });

    it("rejects clearing the parent of a non-country location", async () => {
      getLocationsService.getOneLocation.mockResolvedValue(
        buildExisting({ type: "district" }),
      );

      const promise = updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        { parent_location_id: null },
      );

      await expect(promise).rejects.toBeInstanceOf(
        InvalidLocationHierarchyError,
      );
      expect(updateLocationsRepository.updateLocation).not.toHaveBeenCalled();
    });

    it("allows clearing the parent when the location becomes a country", async () => {
      updateLocationsRepository.updateLocation.mockResolvedValue(
        buildUpdated({ type: "country", parent_location_id: null }),
      );

      await updateLocationsService.updateLocation(USER_ID, LOCATION_ID, {
        parent_location_id: null,
        type: "country",
      });

      expect(getLocationsService.getOneLocation).not.toHaveBeenCalled();
      expect(updateLocationsRepository.updateLocation).toHaveBeenCalledWith(
        LOCATION_ID,
        { parent_location_id: null, type: "country" },
        transaction,
      );
    });

    it("validates a type-only change against the existing parent", async () => {
      getLocationsService.getOneLocation.mockImplementation(
        async (locationId) =>
          locationId === LOCATION_ID
            ? buildExisting({
                type: "neighborhood",
                parent_location: { id: DISTRICT_ID, name: "Bole" },
              })
            : buildParent({ id: DISTRICT_ID, type: "district" }),
      );

      await updateLocationsService.updateLocation(USER_ID, LOCATION_ID, {
        type: "neighborhood",
      });

      expect(getLocationsService.getOneLocation).toHaveBeenCalledWith(
        DISTRICT_ID,
        transaction,
      );
      expect(updateLocationsRepository.updateLocation).toHaveBeenCalledTimes(1);
    });

    it("rejects a non-country type change when the location has no parent", async () => {
      getLocationsService.getOneLocation.mockResolvedValue(
        buildExisting({
          type: "country",
          parent_location: null,
        }),
      );

      const promise = updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        { type: "district" },
      );

      await expect(promise).rejects.toBeInstanceOf(
        InvalidLocationHierarchyError,
      );
      expect(updateLocationsRepository.updateLocation).not.toHaveBeenCalled();
    });
  });

  describe("repository execution", () => {
    it("returns the updated location unchanged", async () => {
      const updated = buildUpdated({ name: "Renamed" });
      updateLocationsRepository.updateLocation.mockResolvedValue(updated);

      const result = await updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        { name: "Renamed" },
      );

      expect(result).toBe(updated);
    });

    it("throws LocationNotFoundError and rolls back when no row is updated", async () => {
      updateLocationsRepository.updateLocation.mockResolvedValue(null);

      const promise = updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        { name: "Renamed" },
      );

      await expect(promise).rejects.toBeInstanceOf(LocationNotFoundError);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("wraps repository errors in LocationUpdateError and preserves the cause", async () => {
      const databaseError = new Error("update failed");
      updateLocationsRepository.updateLocation.mockRejectedValue(
        databaseError,
      );

      const promise = updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        { name: "Renamed" },
      );

      await expect(promise).rejects.toBeInstanceOf(LocationUpdateError);
      await expect(promise).rejects.toMatchObject({
        code: "LOCATION_UPDATE_FAILED",
        cause: databaseError,
      });
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("does not double-wrap existing application errors", async () => {
      const applicationError = new ApplicationError("already failed", {
        statusCode: 409,
        code: "EXISTING",
      });
      updateLocationsRepository.updateLocation.mockRejectedValue(
        applicationError,
      );

      const promise = updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        { name: "Renamed" },
      );

      await expect(promise).rejects.toBe(applicationError);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("transactions", () => {
    it("uses an external transaction and never commits or rolls it back", async () => {
      const externalCommit = jest.fn<() => Promise<void>>();
      externalCommit.mockResolvedValue(undefined);
      const externalRollback = jest.fn<() => Promise<void>>();
      externalRollback.mockResolvedValue(undefined);
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      const result = await updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        { name: "Renamed" },
        externalTransaction,
      );

      expect(result).toEqual(buildUpdated());
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(updateLocationsRepository.updateLocation).toHaveBeenCalledWith(
        LOCATION_ID,
        { name: "Renamed" },
        externalTransaction,
      );
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("forwards an external transaction to hierarchy lookups", async () => {
      const externalTransaction = {
        commit: jest.fn(),
        rollback: jest.fn(),
      } as unknown as Transaction;
      getLocationsService.getOneLocation.mockResolvedValue(buildParent());

      await updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        {
          parent_location_id: COUNTRY_ID,
          type: "district",
          country_code: "ET",
        },
        externalTransaction,
      );

      expect(getLocationsService.getOneLocation).toHaveBeenCalledWith(
        COUNTRY_ID,
        externalTransaction,
      );
      expect(updateLocationsRepository.updateLocation).toHaveBeenCalledWith(
        LOCATION_ID,
        expect.any(Object),
        externalTransaction,
      );
    });

    it("does not roll back an external transaction when the repository fails", async () => {
      const externalCommit = jest.fn<() => Promise<void>>();
      const externalRollback = jest.fn<() => Promise<void>>();
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      updateLocationsRepository.updateLocation.mockRejectedValue(
        new Error("update failed"),
      );

      const promise = updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        { name: "Renamed" },
        externalTransaction,
      );

      await expect(promise).rejects.toBeInstanceOf(LocationUpdateError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
    });

    it("creates and commits an internal transaction on success", async () => {
      await updateLocationsService.updateLocation(USER_ID, LOCATION_ID, {
        name: "Renamed",
      });

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("creates and rolls back an internal transaction on failure", async () => {
      updateLocationsRepository.updateLocation.mockRejectedValue(
        new Error("update failed"),
      );

      const promise = updateLocationsService.updateLocation(
        USER_ID,
        LOCATION_ID,
        { name: "Renamed" },
      );

      await expect(promise).rejects.toBeInstanceOf(LocationUpdateError);
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });
  });

  describe("request schema", () => {
    it("rejects an empty update payload", () => {
      const result = updateLocationSchema.safeParse({});

      expect(result.success).toBe(false);
    });

    it("allows explicit null for nullable fields", () => {
      const result = updateLocationSchema.safeParse({
        parent_location_id: null,
        latitude: null,
        longitude: null,
      });

      expect(result.success).toBe(true);
    });
  });
});
