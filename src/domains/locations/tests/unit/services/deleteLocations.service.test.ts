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
import { LocationDeletionError } from "../../../../../../src/domains/locations/errors/location.errors";
import { DeleteLocationsRepository } from "../../../../../../src/domains/locations/repositories/deleteLocations.repository";
import { DeleteLocationsService } from "../../../../../../src/domains/locations/services/deleteLocations.service";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const LOCATION_ID = "10000000-0000-4000-8000-000000000002";

describe("DeleteLocationsService", () => {
  let deleteLocationsService: DeleteLocationsService;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let deleteLocationsRepository: jest.Mocked<DeleteLocationsRepository>;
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

    deleteLocationsRepository = {
      deleteLocation: jest.fn(),
    } as unknown as jest.Mocked<DeleteLocationsRepository>;

    deleteLocationsService = new DeleteLocationsService(
      getPermissionService,
      deleteLocationsRepository,
      sequelize as unknown as Sequelize,
    );

    getPermissionService.getPermission.mockResolvedValue(true);
    deleteLocationsRepository.deleteLocation.mockResolvedValue(true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("authorization", () => {
    it("checks location.delete before opening a transaction", async () => {
      await deleteLocationsService.deleteLocation(USER_ID, LOCATION_ID);

      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "location.delete",
      );
    });

    it("throws UnauthorizedError when userId is missing", async () => {
      const promise = deleteLocationsService.deleteLocation(
        "",
        LOCATION_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(UnauthorizedError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(deleteLocationsRepository.deleteLocation).not.toHaveBeenCalled();
    });

    it("throws ForbiddenError and stops when permission is denied", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = deleteLocationsService.deleteLocation(
        USER_ID,
        LOCATION_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(deleteLocationsRepository.deleteLocation).not.toHaveBeenCalled();
    });

    it("preserves permission service failures", async () => {
      const permissionError = new Error("permission store unavailable");
      getPermissionService.getPermission.mockRejectedValue(permissionError);

      const promise = deleteLocationsService.deleteLocation(
        USER_ID,
        LOCATION_ID,
      );

      await expect(promise).rejects.toBe(permissionError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(deleteLocationsRepository.deleteLocation).not.toHaveBeenCalled();
    });
  });

  describe("deletion result", () => {
    it("returns true when the repository deletes the location", async () => {
      const result = await deleteLocationsService.deleteLocation(
        USER_ID,
        LOCATION_ID,
      );

      expect(result).toBe(true);
    });

    it("returns false unchanged when no row is deleted", async () => {
      deleteLocationsRepository.deleteLocation.mockResolvedValue(false);

      const result = await deleteLocationsService.deleteLocation(
        USER_ID,
        LOCATION_ID,
      );

      expect(result).toBe(false);
      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("passes the location id and active transaction to the repository", async () => {
      await deleteLocationsService.deleteLocation(USER_ID, LOCATION_ID);

      expect(deleteLocationsRepository.deleteLocation).toHaveBeenCalledWith(
        LOCATION_ID,
        transaction,
      );
    });

    it("wraps repository database errors in LocationDeletionError and preserves the cause", async () => {
      const databaseError = new Error("delete failed");
      deleteLocationsRepository.deleteLocation.mockRejectedValue(
        databaseError,
      );

      const promise = deleteLocationsService.deleteLocation(
        USER_ID,
        LOCATION_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(LocationDeletionError);
      await expect(promise).rejects.toMatchObject({
        code: "LOCATION_DELETION_FAILED",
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
      deleteLocationsRepository.deleteLocation.mockRejectedValue(
        applicationError,
      );

      const promise = deleteLocationsService.deleteLocation(
        USER_ID,
        LOCATION_ID,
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

      const result = await deleteLocationsService.deleteLocation(
        USER_ID,
        LOCATION_ID,
        externalTransaction,
      );

      expect(result).toBe(true);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(deleteLocationsRepository.deleteLocation).toHaveBeenCalledWith(
        LOCATION_ID,
        externalTransaction,
      );
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("does not roll back an external transaction when the repository fails", async () => {
      const externalCommit = jest.fn<() => Promise<void>>();
      const externalRollback = jest.fn<() => Promise<void>>();
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      deleteLocationsRepository.deleteLocation.mockRejectedValue(
        new Error("delete failed"),
      );

      const promise = deleteLocationsService.deleteLocation(
        USER_ID,
        LOCATION_ID,
        externalTransaction,
      );

      await expect(promise).rejects.toBeInstanceOf(LocationDeletionError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
    });

    it("creates and commits an internal transaction on success", async () => {
      await deleteLocationsService.deleteLocation(USER_ID, LOCATION_ID);

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("creates and rolls back an internal transaction on failure", async () => {
      deleteLocationsRepository.deleteLocation.mockRejectedValue(
        new Error("delete failed"),
      );

      const promise = deleteLocationsService.deleteLocation(
        USER_ID,
        LOCATION_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(LocationDeletionError);
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });
  });
});
