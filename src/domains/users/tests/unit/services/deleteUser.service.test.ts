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
import { ApplicationError } from "../../../../../cross-cutting/error_handling/application-error";
import { GetPermissionService } from "../../../../../cross-cutting/authorization/service/getPermission.service";
import {
  ForbiddenError,
  UnauthorizedError,
  UserDeletionError,
  UserRoleAssignmentNotFoundError,
  UserRoleDeletionError,
} from "../../../errors/user.errors";
import { DeleteUserRepository } from "../../../repositories/deleteUser.repository";
import type { UserRepository } from "../../../repositories/user.repository";
import { DeleteUserService } from "../../../services/deleteUser.service";

const ACTOR_USER_ID = "10000000-0000-4000-8000-000000000001";
const TARGET_USER_ID = "10000000-0000-4000-8000-000000000003";
const ROLE_ID = "20000000-0000-4000-8000-000000000001";
const FORBIDDEN_MESSAGE =
  "You do not have permission to perform this action.";

describe("DeleteUserService", () => {
  let deleteUserService: DeleteUserService;
  let userRepository: jest.Mocked<UserRepository>;
  let deleteUserRepository: jest.Mocked<DeleteUserRepository>;
  let getPermissionService: jest.Mocked<GetPermissionService>;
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

    sequelize = {
      transaction: transactionMock,
    };

    userRepository = {
      findByKeycloakSubject: jest.fn(),
      getUserPermissions: jest.fn(),
      getRoleId: jest.fn(),
      getUserRole: jest.fn(),
      getUserPlatformRoleId: jest.fn(),
    } as unknown as jest.Mocked<UserRepository>;

    deleteUserRepository = {
      deleteUser: jest.fn(),
      deleteUserRole: jest.fn(),
    } as unknown as jest.Mocked<DeleteUserRepository>;

    getPermissionService = {
      getPermission: jest.fn(),
      checkRoleHierarchy: jest.fn(),
    } as unknown as jest.Mocked<GetPermissionService>;

    deleteUserService = new DeleteUserService(
      userRepository,
      deleteUserRepository,
      getPermissionService,
      sequelize as unknown as Sequelize,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("throws UnauthorizedError when the actor id is missing", async () => {
    const promise = deleteUserService.deleteUser("", true);

    await expect(promise).rejects.toBeInstanceOf(UnauthorizedError);

    expect(getPermissionService.getPermission).not.toHaveBeenCalled();
    expect(userRepository.getUserPlatformRoleId).not.toHaveBeenCalled();
    expect(sequelize.transaction).not.toHaveBeenCalled();
    expect(deleteUserRepository.deleteUser).not.toHaveBeenCalled();
    expect(deleteUserRepository.deleteUserRole).not.toHaveBeenCalled();
  });

  describe("input validation", () => {
    it("throws a 400 bad request error when deleting another user without a target user id", async () => {
      const invalidTargets: (string | undefined)[] = [
        undefined,
        null as unknown as string,
        "",
      ];

      for (const invalidTarget of invalidTargets) {
        const promise = deleteUserService.deleteUser(
          ACTOR_USER_ID,
          false,
          invalidTarget,
        );

        await expect(promise).rejects.toBeInstanceOf(ApplicationError);
        await expect(promise).rejects.toMatchObject({
          statusCode: 400,
          code: "INVALID_USER_ID",
        });
      }

      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(userRepository.getUserPlatformRoleId).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(deleteUserRepository.deleteUser).not.toHaveBeenCalled();
      expect(deleteUserRepository.deleteUserRole).not.toHaveBeenCalled();
    });
  });

  describe("permission checking", () => {
    it("checks user.delete_self with the authenticated user id for self deletion", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = deleteUserService.deleteUser(ACTOR_USER_ID, true);

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      await expect(promise).rejects.toThrow(FORBIDDEN_MESSAGE);

      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        "user.delete_self",
      );
      expect(userRepository.getUserPlatformRoleId).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(deleteUserRepository.deleteUser).not.toHaveBeenCalled();
      expect(deleteUserRepository.deleteUserRole).not.toHaveBeenCalled();
    });

    it("checks user.delete with the actor id when deleting another user", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = deleteUserService.deleteUser(
        ACTOR_USER_ID,
        false,
        TARGET_USER_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      await expect(promise).rejects.toThrow(FORBIDDEN_MESSAGE);

      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        "user.delete",
      );
      expect(userRepository.getUserPlatformRoleId).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(deleteUserRepository.deleteUser).not.toHaveBeenCalled();
      expect(deleteUserRepository.deleteUserRole).not.toHaveBeenCalled();
    });
  });

  describe("missing target role assignment", () => {
    it("throws UserRoleAssignmentNotFoundError without starting a transaction when the target has no role assignment", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId.mockResolvedValue(null);

      const promise = deleteUserService.deleteUser(
        ACTOR_USER_ID,
        false,
        TARGET_USER_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(
        UserRoleAssignmentNotFoundError,
      );

      expect(userRepository.getUserPlatformRoleId).toHaveBeenCalledTimes(1);
      expect(userRepository.getUserPlatformRoleId).toHaveBeenCalledWith(
        TARGET_USER_ID,
      );
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(deleteUserRepository.deleteUser).not.toHaveBeenCalled();
      expect(deleteUserRepository.deleteUserRole).not.toHaveBeenCalled();
    });
  });

  describe("soft deletion failure", () => {
    it("throws UserDeletionError and rolls back when the soft deletion affects no rows", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId.mockResolvedValue(ROLE_ID);
      deleteUserRepository.deleteUser.mockResolvedValue(false);

      const promise = deleteUserService.deleteUser(
        ACTOR_USER_ID,
        false,
        TARGET_USER_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(UserDeletionError);

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(deleteUserRepository.deleteUser).toHaveBeenCalledTimes(1);
      expect(deleteUserRepository.deleteUser).toHaveBeenCalledWith(
        TARGET_USER_ID,
        transaction,
      );
      expect(deleteUserRepository.deleteUserRole).not.toHaveBeenCalled();
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("wraps unexpected database errors from the soft deletion in UserDeletionError", async () => {
      const databaseError = new Error("write failed");
      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId.mockResolvedValue(ROLE_ID);
      deleteUserRepository.deleteUser.mockRejectedValue(databaseError);

      const promise = deleteUserService.deleteUser(
        ACTOR_USER_ID,
        false,
        TARGET_USER_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(UserDeletionError);
      expect(deleteUserRepository.deleteUser).toHaveBeenCalledWith(
        TARGET_USER_ID,
        transaction,
      );
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(deleteUserRepository.deleteUser).toHaveBeenCalledTimes(1);
      expect(deleteUserRepository.deleteUserRole).not.toHaveBeenCalled();
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });
  });

  describe("role deletion failure", () => {
    it("throws UserRoleDeletionError and rolls back when the role deletion affects no rows", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId.mockResolvedValue(ROLE_ID);
      deleteUserRepository.deleteUser.mockResolvedValue(true);
      deleteUserRepository.deleteUserRole.mockResolvedValue(false);

      const promise = deleteUserService.deleteUser(
        ACTOR_USER_ID,
        false,
        TARGET_USER_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(UserRoleDeletionError);

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(deleteUserRepository.deleteUser).toHaveBeenCalledTimes(1);
      expect(deleteUserRepository.deleteUser).toHaveBeenCalledWith(
        TARGET_USER_ID,
        transaction,
      );
      expect(deleteUserRepository.deleteUserRole).toHaveBeenCalledTimes(1);
      expect(deleteUserRepository.deleteUserRole).toHaveBeenCalledWith(
        TARGET_USER_ID,
        ROLE_ID,
        transaction,
      );
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("wraps unexpected database errors from the role deletion in UserRoleDeletionError", async () => {
      const databaseError = new Error("destroy failed");
      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId.mockResolvedValue(ROLE_ID);
      deleteUserRepository.deleteUser.mockResolvedValue(true);
      deleteUserRepository.deleteUserRole.mockRejectedValue(databaseError);

      const promise = deleteUserService.deleteUser(
        ACTOR_USER_ID,
        false,
        TARGET_USER_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(UserRoleDeletionError);

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(deleteUserRepository.deleteUser).toHaveBeenCalledTimes(1);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });
  });

  describe("successful deletion", () => {
    it("deletes another user and their role assignment, commits, and returns true", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId.mockResolvedValue(ROLE_ID);
      deleteUserRepository.deleteUser.mockResolvedValue(true);
      deleteUserRepository.deleteUserRole.mockResolvedValue(true);

      const result = await deleteUserService.deleteUser(
        ACTOR_USER_ID,
        false,
        TARGET_USER_ID,
      );

      expect(result).toBe(true);
      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        "user.delete",
      );
      expect(userRepository.getUserPlatformRoleId).toHaveBeenCalledTimes(1);
      expect(userRepository.getUserPlatformRoleId).toHaveBeenCalledWith(
        TARGET_USER_ID,
      );
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(deleteUserRepository.deleteUser).toHaveBeenCalledTimes(1);
      expect(deleteUserRepository.deleteUser).toHaveBeenCalledWith(
        TARGET_USER_ID,
        transaction,
      );
      expect(deleteUserRepository.deleteUserRole).toHaveBeenCalledTimes(1);
      expect(deleteUserRepository.deleteUserRole).toHaveBeenCalledWith(
        TARGET_USER_ID,
        ROLE_ID,
        transaction,
      );
      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("deletes the authenticated user and ignores a param user id when deleting self", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId.mockResolvedValue(ROLE_ID);
      deleteUserRepository.deleteUser.mockResolvedValue(true);
      deleteUserRepository.deleteUserRole.mockResolvedValue(true);

      const result = await deleteUserService.deleteUser(
        ACTOR_USER_ID,
        true,
        TARGET_USER_ID,
      );

      expect(result).toBe(true);
      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        "user.delete_self",
      );
      expect(userRepository.getUserPlatformRoleId).toHaveBeenCalledWith(
        ACTOR_USER_ID,
      );
      expect(deleteUserRepository.deleteUser).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        transaction,
      );
      expect(deleteUserRepository.deleteUserRole).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        ROLE_ID,
        transaction,
      );
      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("uses an externally supplied transaction without committing or rolling it back", async () => {
      const externalCommit = jest.fn<() => Promise<void>>();
      externalCommit.mockResolvedValue(undefined);
      const externalRollback = jest.fn<() => Promise<void>>();
      externalRollback.mockResolvedValue(undefined);
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId.mockResolvedValue(ROLE_ID);
      deleteUserRepository.deleteUser.mockResolvedValue(true);
      deleteUserRepository.deleteUserRole.mockResolvedValue(true);

      const result = await deleteUserService.deleteUser(
        ACTOR_USER_ID,
        false,
        TARGET_USER_ID,
        externalTransaction,
      );

      expect(result).toBe(true);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(deleteUserRepository.deleteUser).toHaveBeenCalledWith(
        TARGET_USER_ID,
        externalTransaction,
      );
      expect(deleteUserRepository.deleteUserRole).toHaveBeenCalledWith(
        TARGET_USER_ID,
        ROLE_ID,
        externalTransaction,
      );
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("propagates failures without rolling back an externally supplied transaction", async () => {
      const databaseError = new Error("delete failed");
      const externalCommit = jest.fn<() => Promise<void>>();
      const externalRollback = jest.fn<() => Promise<void>>();
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId.mockResolvedValue(ROLE_ID);
      deleteUserRepository.deleteUser.mockRejectedValue(databaseError);

      const promise = deleteUserService.deleteUser(
        ACTOR_USER_ID,
        false,
        TARGET_USER_ID,
        externalTransaction,
      );

      await expect(promise).rejects.toBeInstanceOf(UserDeletionError);

      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(deleteUserRepository.deleteUser).toHaveBeenCalledWith(
        TARGET_USER_ID,
        externalTransaction,
      );
      expect(deleteUserRepository.deleteUserRole).not.toHaveBeenCalled();
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });
  });
});
