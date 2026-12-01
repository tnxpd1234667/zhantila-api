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
  LocationCreationError,
  LocationNotFoundError,
} from "../../../../../../src/domains/locations/errors/location.errors";
import { CreateLocationsRepository } from "../../../../../../src/domains/locations/repositories/createLocations.repository";
import type { CreateLocation } from "../../../../../../src/domains/locations/request-schemas/createLocations.schema";
import type { CreateLocationResponse } from "../../../../../../src/domains/locations/response-schemas/createLocations.schema";
import type { GetLocationSchema } from "../../../../../../src/domains/locations/response-schemas/getLocations.schema";
import { CreateLocationsService } from "../../../../../../src/domains/locations/services/createLocations.service";
import type { GetLocationsService } from "../../../../../../src/domains/locations/services/getLocations.service";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const COUNTRY_ID = "10000000-0000-4000-8000-000000000002";
const DISTRICT_ID = "10000000-0000-4000-8000-000000000003";
const LOCATION_ID = "10000000-0000-4000-8000-000000000004";

function buildPayload(
  overrides: Partial<CreateLocation> = {},
): CreateLocation {
  return {
    name: "Ethiopia",
    type: "country",
    country_code: "ET",
    ...overrides,
  };
}

function buildCreated(
  overrides: Partial<CreateLocationResponse> = {},
): CreateLocationResponse {
  return {
    id: LOCATION_ID,
    name: "Ethiopia",
    type: "country",
    parent_location_id: null,
    country_code: "ET",
    latitude: null,
    longitude: null,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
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

describe("CreateLocationsService", () => {
  let createLocationsService: CreateLocationsService;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let getLocationsService: jest.Mocked<GetLocationsService>;
  let createLocationsRepository: jest.Mocked<CreateLocationsRepository>;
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

    createLocationsRepository = {
      createLocation: jest.fn(),
    } as unknown as jest.Mocked<CreateLocationsRepository>;

    createLocationsService = new CreateLocationsService(
      getPermissionService,
      getLocationsService,
      createLocationsRepository,
      sequelize as unknown as Sequelize,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("authorization", () => {
    it("checks location.create before any transaction work", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      createLocationsRepository.createLocation.mockResolvedValue(
        buildCreated(),
      );

      await createLocationsService.createLocation(
        USER_ID,
        buildPayload(),
      );

      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "location.create",
      );
    });

    it("throws UnauthorizedError when userId is missing", async () => {
      const promise = createLocationsService.createLocation(
        "",
        buildPayload(),
      );

      await expect(promise).rejects.toBeInstanceOf(UnauthorizedError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(createLocationsRepository.createLocation).not.toHaveBeenCalled();
    });

    it("throws ForbiddenError and stops when permission is denied", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = createLocationsService.createLocation(
        USER_ID,
        buildPayload(),
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);

      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(getLocationsService.getOneLocation).not.toHaveBeenCalled();
      expect(createLocationsRepository.createLocation).not.toHaveBeenCalled();
    });

    it("preserves permission service failures", async () => {
      const permissionError = new Error("permission store unavailable");
      getPermissionService.getPermission.mockRejectedValue(permissionError);

      const promise = createLocationsService.createLocation(
        USER_ID,
        buildPayload(),
      );

      await expect(promise).rejects.toBe(permissionError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(createLocationsRepository.createLocation).not.toHaveBeenCalled();
    });
  });

  describe("parent validation", () => {
    it("skips the parent lookup for country roots", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      createLocationsRepository.createLocation.mockResolvedValue(
        buildCreated(),
      );

      await createLocationsService.createLocation(
        USER_ID,
        buildPayload({ type: "country" }),
      );

      expect(getLocationsService.getOneLocation).not.toHaveBeenCalled();
    });

    it("looks up the supplied parent with the active transaction", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getLocationsService.getOneLocation.mockResolvedValue(buildParent());
      createLocationsRepository.createLocation.mockResolvedValue(
        buildCreated({
          type: "district",
          parent_location_id: COUNTRY_ID,
        }),
      );

      await createLocationsService.createLocation(
        USER_ID,
        buildPayload({
          type: "district",
          parent_location_id: COUNTRY_ID,
        }),
      );

      expect(getLocationsService.getOneLocation).toHaveBeenCalledTimes(1);
      expect(getLocationsService.getOneLocation).toHaveBeenCalledWith(
        COUNTRY_ID,
        transaction,
      );
    });

    it("forwards an external transaction to the parent lookup", async () => {
      const externalTransaction = {
        commit: jest.fn(),
        rollback: jest.fn(),
      } as unknown as Transaction;
      getPermissionService.getPermission.mockResolvedValue(true);
      getLocationsService.getOneLocation.mockResolvedValue(buildParent());
      createLocationsRepository.createLocation.mockResolvedValue(
        buildCreated({ type: "district", parent_location_id: COUNTRY_ID }),
      );

      await createLocationsService.createLocation(
        USER_ID,
        buildPayload({
          type: "district",
          parent_location_id: COUNTRY_ID,
        }),
        externalTransaction,
      );

      expect(getLocationsService.getOneLocation).toHaveBeenCalledWith(
        COUNTRY_ID,
        externalTransaction,
      );
      expect(createLocationsRepository.createLocation).toHaveBeenCalledWith(
        expect.any(Object),
        externalTransaction,
      );
    });

    it("throws LocationNotFoundError when the parent does not exist", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getLocationsService.getOneLocation.mockResolvedValue(null);

      const promise = createLocationsService.createLocation(
        USER_ID,
        buildPayload({
          type: "district",
          parent_location_id: COUNTRY_ID,
        }),
      );

      await expect(promise).rejects.toBeInstanceOf(LocationNotFoundError);
      expect(createLocationsRepository.createLocation).not.toHaveBeenCalled();
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("allows matching country codes", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getLocationsService.getOneLocation.mockResolvedValue(
        buildParent({ country_code: "ET" }),
      );
      const created = buildCreated({
        type: "district",
        parent_location_id: COUNTRY_ID,
      });
      createLocationsRepository.createLocation.mockResolvedValue(created);

      const result = await createLocationsService.createLocation(
        USER_ID,
        buildPayload({
          type: "district",
          parent_location_id: COUNTRY_ID,
          country_code: "ET",
        }),
      );

      expect(result).toBe(created);
      expect(createLocationsRepository.createLocation).toHaveBeenCalledTimes(
        1,
      );
    });

    it("throws a country-code mismatch error and does not create", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getLocationsService.getOneLocation.mockResolvedValue(
        buildParent({ country_code: "KE" }),
      );

      const promise = createLocationsService.createLocation(
        USER_ID,
        buildPayload({
          type: "district",
          parent_location_id: COUNTRY_ID,
          country_code: "ET",
        }),
      );

      await expect(promise).rejects.toBeInstanceOf(
        LocationCountryCodeMismatchError,
      );
      expect(createLocationsRepository.createLocation).not.toHaveBeenCalled();
      expect(rollbackMock).toHaveBeenCalledTimes(1);
    });

    it("rejects a country with a parent before opening a transaction", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);

      const promise = createLocationsService.createLocation(
        USER_ID,
        buildPayload({ type: "country", parent_location_id: COUNTRY_ID }),
      );

      await expect(promise).rejects.toBeInstanceOf(
        InvalidLocationHierarchyError,
      );
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(getLocationsService.getOneLocation).not.toHaveBeenCalled();
      expect(createLocationsRepository.createLocation).not.toHaveBeenCalled();
    });

    it("rejects a non-country without a parent before opening a transaction", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);

      const promise = createLocationsService.createLocation(
        USER_ID,
        buildPayload({ type: "district" }),
      );

      await expect(promise).rejects.toBeInstanceOf(
        InvalidLocationHierarchyError,
      );
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(createLocationsRepository.createLocation).not.toHaveBeenCalled();
    });

    it("rejects an invalid parent-child type combination", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getLocationsService.getOneLocation.mockResolvedValue(
        buildParent({ type: "district" }),
      );

      const promise = createLocationsService.createLocation(
        USER_ID,
        buildPayload({
          type: "district",
          parent_location_id: DISTRICT_ID,
        }),
      );

      await expect(promise).rejects.toBeInstanceOf(
        InvalidLocationHierarchyError,
      );
      expect(createLocationsRepository.createLocation).not.toHaveBeenCalled();
    });
  });

  describe("creation", () => {
    it("generates an id and timestamps and forwards the payload", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      const created = buildCreated();
      createLocationsRepository.createLocation.mockResolvedValue(created);

      const result = await createLocationsService.createLocation(
        USER_ID,
        buildPayload({ name: "Kenya", country_code: "KE" }),
      );

      expect(result).toBe(created);
      expect(createLocationsRepository.createLocation).toHaveBeenCalledTimes(
        1,
      );

      const params = createLocationsRepository.createLocation.mock.calls[0][0];
      expect(params.id).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
      expect(params).toMatchObject({
        name: "Kenya",
        type: "country",
        parentLocationId: undefined,
        countryCode: "KE",
        latitude: undefined,
        longitude: undefined,
      });
      expect(params.createdAt).toBeInstanceOf(Date);
      expect(params.updatedAt).toBe(params.createdAt);
    });

    it("forwards optional coordinates and parent id", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getLocationsService.getOneLocation.mockResolvedValue(
        buildParent({ type: "district", country_code: "ET" }),
      );
      createLocationsRepository.createLocation.mockResolvedValue(
        buildCreated({
          type: "neighborhood",
          parent_location_id: DISTRICT_ID,
        }),
      );

      await createLocationsService.createLocation(
        USER_ID,
        buildPayload({
          type: "neighborhood",
          parent_location_id: DISTRICT_ID,
          latitude: 9.032,
          longitude: 38.7469,
        }),
      );

      expect(createLocationsRepository.createLocation).toHaveBeenCalledWith(
        expect.objectContaining({
          parentLocationId: DISTRICT_ID,
          latitude: 9.032,
          longitude: 38.7469,
        }),
        transaction,
      );
    });

    it("returns the repository result unchanged", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      const created = buildCreated();
      createLocationsRepository.createLocation.mockResolvedValue(created);

      const result = await createLocationsService.createLocation(
        USER_ID,
        buildPayload(),
      );

      expect(result).toBe(created);
    });

    it("wraps repository errors in LocationCreationError preserving the cause", async () => {
      const databaseError = new Error("insert failed");
      getPermissionService.getPermission.mockResolvedValue(true);
      createLocationsRepository.createLocation.mockRejectedValue(
        databaseError,
      );

      const promise = createLocationsService.createLocation(
        USER_ID,
        buildPayload(),
      );

      await expect(promise).rejects.toBeInstanceOf(LocationCreationError);
      await expect(promise).rejects.toMatchObject({
        code: "LOCATION_CREATION_FAILED",
        cause: databaseError,
      });
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("preserves existing application errors", async () => {
      const applicationError = new ApplicationError("already failed", {
        statusCode: 409,
        code: "EXISTING",
      });
      getPermissionService.getPermission.mockResolvedValue(true);
      createLocationsRepository.createLocation.mockRejectedValue(
        applicationError,
      );

      const promise = createLocationsService.createLocation(
        USER_ID,
        buildPayload(),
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

      getPermissionService.getPermission.mockResolvedValue(true);
      createLocationsRepository.createLocation.mockResolvedValue(
        buildCreated(),
      );

      await createLocationsService.createLocation(
        USER_ID,
        buildPayload(),
        externalTransaction,
      );

      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
      expect(createLocationsRepository.createLocation).toHaveBeenCalledWith(
        expect.any(Object),
        externalTransaction,
      );
    });

    it("does not roll back an external transaction on failure", async () => {
      const externalCommit = jest.fn<() => Promise<void>>();
      const externalRollback = jest.fn<() => Promise<void>>();
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      getPermissionService.getPermission.mockResolvedValue(true);
      createLocationsRepository.createLocation.mockRejectedValue(
        new Error("insert failed"),
      );

      const promise = createLocationsService.createLocation(
        USER_ID,
        buildPayload(),
        externalTransaction,
      );

      await expect(promise).rejects.toBeInstanceOf(LocationCreationError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
    });

    it("creates and commits an internal transaction on success", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      createLocationsRepository.createLocation.mockResolvedValue(
        buildCreated(),
      );

      await createLocationsService.createLocation(
        USER_ID,
        buildPayload(),
      );

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
      expect(createLocationsRepository.createLocation).toHaveBeenCalledWith(
        expect.any(Object),
        transaction,
      );
    });

    it("creates and rolls back an internal transaction on failure", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      createLocationsRepository.createLocation.mockRejectedValue(
        new Error("insert failed"),
      );

      const promise = createLocationsService.createLocation(
        USER_ID,
        buildPayload(),
      );

      await expect(promise).rejects.toBeInstanceOf(LocationCreationError);
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).toHaveBeenCalledTimes(1);
    });
  });
});
