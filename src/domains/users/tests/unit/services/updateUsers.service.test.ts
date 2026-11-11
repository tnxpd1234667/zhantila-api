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
import { RoleNotFoundError } from "../../../../../cross-cutting/authorization/errors/authorization.errors";
import { GetPermissionService } from "../../../../../cross-cutting/authorization/service/getPermission.service";
import type {
  PlatformUserRoles,
  Users,
} from "../../../../../Infrastructure/postgres-sequelize/models";
import {
  ForbiddenError,
  UnauthorizedError,
  UserNotFoundError,
  UserRoleAssignmentNotFoundError,
  UserRoleUpdateError,
  UserUpdateError,
} from "../../../errors/user.errors";
import type { UserRepository } from "../../../repositories/user.repository";
import { UserUpdateRepository } from "../../../repositories/updateUsers.repository";
import { GetUsersService } from "../../../services/getUsers.service";
import { UpdateUsersService } from "../../../services/updateUsers.service";
import type { UserWithRoleIds } from "../../../types/getUsers.type";

const ACTOR_USER_ID = "10000000-0000-4000-8000-000000000001";
const TARGET_USER_ID = "10000000-0000-4000-8000-000000000003";
const ACTOR_ROLE_ID = "20000000-0000-4000-8000-000000000003";
const TARGET_ROLE_ID = "20000000-0000-4000-8000-000000000001";
const NEW_ROLE_ID = "20000000-0000-4000-8000-000000000002";
const OLD_ROLE_ID = "20000000-0000-4000-8000-000000000004";
const USER_ROLE_ASSIGNMENT_ID = "30000000-0000-4000-8000-000000000001";
const FORBIDDEN_MESSAGE =
  "You do not have permission to perform this action.";

function buildUser(
  overrides: Partial<UserWithRoleIds> = {},
): UserWithRoleIds {
  return {
    id: ACTOR_USER_ID,
    keycloakSubject: "test-keycloak-subject",
    email: "johndoe@gmail.com",
    displayName: "John Doe",
    refCode: "ABCDEFGHJK",
    locationId: "10000000-0000-4000-8000-000000000002",
    deletedAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-02T00:00:00.000Z"),
    userRoleIds: [USER_ROLE_ASSIGNMENT_ID],
    ...overrides,
  } as unknown as UserWithRoleIds;
}

function buildUserRole(): PlatformUserRoles {
  return {
    id: USER_ROLE_ASSIGNMENT_ID,
    userId: TARGET_USER_ID,
    roleId: NEW_ROLE_ID,
  } as unknown as PlatformUserRoles;
}

describe("UpdateUsersService", () => {
  let updateUsersService: UpdateUsersService;
  let getUsersService: jest.Mocked<GetUsersService>;
  let userUpdateRepository: jest.Mocked<UserUpdateRepository>;
  let userRepository: jest.Mocked<UserRepository>;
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

    getUsersService = {
      getOneUser: jest.fn(),
      getAllUsers: jest.fn(),
    } as unknown as jest.Mocked<GetUsersService>;

    userUpdateRepository = {
      updateUser: jest.fn(),
      updateUserRole: jest.fn(),
    } as unknown as jest.Mocked<UserUpdateRepository>;

    userRepository = {
      findByKeycloakSubject: jest.fn(),
      getUserPermissions: jest.fn(),
      getRoleId: jest.fn(),
      getUserRole: jest.fn(),
      getUserPlatformRoleId: jest.fn(),
    } as unknown as jest.Mocked<UserRepository>;

    getPermissionService = {
      getPermission: jest.fn(),
      checkRoleHierarchy: jest.fn(),
    } as unknown as jest.Mocked<GetPermissionService>;

    updateUsersService = new UpdateUsersService(
      getUsersService,
      userUpdateRepository,
      userRepository,
      getPermissionService,
      sequelize as unknown as Sequelize,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("updateUser", () => {
    it("throws ForbiddenError without opening a transaction when user.update_self is missing", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = updateUsersService.updateUser(ACTOR_USER_ID, {
        display_name: "New Name",
      });

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      await expect(promise).rejects.toThrow(FORBIDDEN_MESSAGE);

      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        "user.update_self",
      );
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(getUsersService.getOneUser).not.toHaveBeenCalled();
      expect(userUpdateRepository.updateUser).not.toHaveBeenCalled();
    });

    it("throws UserNotFoundError and rolls back when the authenticated user does not exist", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersService.getOneUser.mockRejectedValue(
        new UserNotFoundError(),
      );

      const promise = updateUsersService.updateUser(ACTOR_USER_ID, {
        display_name: "New Name",
      });

      await expect(promise).rejects.toBeInstanceOf(UserNotFoundError);

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(getUsersService.getOneUser).toHaveBeenCalledTimes(1);
      expect(getUsersService.getOneUser).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        ACTOR_USER_ID,
        false,
        true,
      );
      expect(userUpdateRepository.updateUser).not.toHaveBeenCalled();
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("throws UserNotFoundError and rolls back when the update repository returns no user", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersService.getOneUser.mockResolvedValue(buildUser());
      userUpdateRepository.updateUser.mockResolvedValue(null);

      const promise = updateUsersService.updateUser(ACTOR_USER_ID, {
        display_name: "New Name",
      });

      await expect(promise).rejects.toBeInstanceOf(UserNotFoundError);

      expect(userUpdateRepository.updateUser).toHaveBeenCalledTimes(1);
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("throws UserUpdateError and rolls back when the update repository fails", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersService.getOneUser.mockResolvedValue(buildUser());
      userUpdateRepository.updateUser.mockRejectedValue(
        new Error("write failed"),
      );

      const promise = updateUsersService.updateUser(ACTOR_USER_ID, {
        display_name: "New Name",
      });

      await expect(promise).rejects.toBeInstanceOf(UserUpdateError);

      expect(getUsersService.getOneUser).toHaveBeenCalledTimes(1);
      expect(userUpdateRepository.updateUser).toHaveBeenCalledTimes(1);
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("updates the authenticated profile, commits, and returns the updated user", async () => {
      const updatedUser = buildUser({ displayName: "New Name" });
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersService.getOneUser.mockResolvedValue(buildUser());
      userUpdateRepository.updateUser.mockResolvedValue(updatedUser);

      const payload = { display_name: "New Name" };
      const result = await updateUsersService.updateUser(
        ACTOR_USER_ID,
        payload,
      );

      expect(result).toBe(updatedUser);
      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        "user.update_self",
      );
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(getUsersService.getOneUser).toHaveBeenCalledTimes(1);
      expect(userUpdateRepository.updateUser).toHaveBeenCalledTimes(1);
      expect(userUpdateRepository.updateUser).toHaveBeenCalledWith(
        {
          userId: ACTOR_USER_ID,
          displayName: "New Name",
          locationId: undefined,
        },
        transaction,
      );
      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("uses an externally supplied transaction without committing or rolling it back", async () => {
      const updatedUser = buildUser({ displayName: "New Name" });
      const externalCommit = jest.fn<() => Promise<void>>();
      externalCommit.mockResolvedValue(undefined);
      const externalRollback = jest.fn<() => Promise<void>>();
      externalRollback.mockResolvedValue(undefined);
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersService.getOneUser.mockResolvedValue(buildUser());
      userUpdateRepository.updateUser.mockResolvedValue(updatedUser);

      const result = await updateUsersService.updateUser(
        ACTOR_USER_ID,
        { display_name: "New Name" },
        externalTransaction,
      );

      expect(result).toBe(updatedUser);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(userUpdateRepository.updateUser).toHaveBeenCalledWith(
        {
          userId: ACTOR_USER_ID,
          displayName: "New Name",
          locationId: undefined,
        },
        externalTransaction,
      );
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("propagates failures without rolling back an externally supplied transaction", async () => {
      const databaseError = new Error("write failed");
      const externalCommit = jest.fn<() => Promise<void>>();
      const externalRollback = jest.fn<() => Promise<void>>();
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersService.getOneUser.mockResolvedValue(buildUser());
      userUpdateRepository.updateUser.mockRejectedValue(databaseError);

      const promise = updateUsersService.updateUser(
        ACTOR_USER_ID,
        { display_name: "New Name" },
        externalTransaction,
      );

      await expect(promise).rejects.toBeInstanceOf(UserUpdateError);

      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(userUpdateRepository.updateUser).toHaveBeenCalledWith(
        expect.objectContaining({ userId: ACTOR_USER_ID }),
        externalTransaction,
      );
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });
  });

  describe("updateUserRole", () => {
    it("throws UnauthorizedError when user id is missing", async () => {
      const promise = updateUsersService.updateUserRole(
        "",
        TARGET_USER_ID,
        "customer",
        "moderator"
      );

      await expect(promise).rejects.toBeInstanceOf(UnauthorizedError);

      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
    });

    it("throws ForbiddenError without repository or transaction work when user.role_change is missing", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = updateUsersService.updateUserRole(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        "customer",
        "moderator",
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);

      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        "user.role_change",
      );
      expect(userRepository.getUserPlatformRoleId).not.toHaveBeenCalled();
      expect(userRepository.getRoleId).not.toHaveBeenCalled();
      expect(
        getPermissionService.checkRoleHierarchy,
      ).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(userUpdateRepository.updateUserRole).not.toHaveBeenCalled();
    });

    it("throws UserRoleAssignmentNotFoundError when the actor has no role assignment", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId.mockResolvedValue(null);

      const promise = updateUsersService.updateUserRole(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        "customer",
        "moderator",
      );

      await expect(promise).rejects.toBeInstanceOf(
        UserRoleAssignmentNotFoundError,
      );

      expect(userRepository.getUserPlatformRoleId).toHaveBeenCalledTimes(1);
      expect(userRepository.getUserPlatformRoleId).toHaveBeenCalledWith(
        ACTOR_USER_ID,
      );
      expect(userRepository.getRoleId).not.toHaveBeenCalled();
      expect(userRepository.getUserRole).not.toHaveBeenCalled();
      expect(
        getPermissionService.checkRoleHierarchy,
      ).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(userUpdateRepository.updateUserRole).not.toHaveBeenCalled();
    });

    it("throws RoleNotFoundError when the new role does not exist", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId.mockResolvedValue(ACTOR_ROLE_ID);
      userRepository.getRoleId.mockResolvedValue(null);

      const promise = updateUsersService.updateUserRole(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        "customer",
        "missing-role",
      );

      await expect(promise).rejects.toBeInstanceOf(RoleNotFoundError);
      await expect(promise).rejects.toThrow(
        'The platform role "missing-role" was not found.',
      );

      expect(userRepository.getRoleId).toHaveBeenCalledTimes(1);
      expect(userRepository.getRoleId).toHaveBeenCalledWith("missing-role");
      expect(userRepository.getUserPlatformRoleId).toHaveBeenNthCalledWith(
        1,
        ACTOR_USER_ID,
      );
      expect(userRepository.getUserRole).not.toHaveBeenCalled();
      expect(
        getPermissionService.checkRoleHierarchy,
      ).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(userUpdateRepository.updateUserRole).not.toHaveBeenCalled();
    });

    it("throws UserRoleAssignmentNotFoundError when the target has no role assignment", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId
        .mockResolvedValueOnce(ACTOR_ROLE_ID)
        .mockResolvedValueOnce(null);
      userRepository.getRoleId.mockResolvedValue(NEW_ROLE_ID);

      const promise = updateUsersService.updateUserRole(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        "customer",
        "moderator",
      );

      await expect(promise).rejects.toBeInstanceOf(
        UserRoleAssignmentNotFoundError,
      );

      expect(userRepository.getUserPlatformRoleId).toHaveBeenNthCalledWith(
        1,
        ACTOR_USER_ID,
      );
      expect(userRepository.getUserPlatformRoleId).toHaveBeenNthCalledWith(
        2,
        TARGET_USER_ID,
      );
      expect(userRepository.getRoleId).toHaveBeenCalledWith("moderator");
      expect(userRepository.getUserRole).not.toHaveBeenCalled();
      expect(
        getPermissionService.checkRoleHierarchy,
      ).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(userUpdateRepository.updateUserRole).not.toHaveBeenCalled();
    });

    it("throws RoleNotFoundError when the old role does not exist", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId
        .mockResolvedValueOnce(ACTOR_ROLE_ID)
        .mockResolvedValueOnce(TARGET_ROLE_ID);
      userRepository.getRoleId
        .mockResolvedValueOnce(NEW_ROLE_ID)
        .mockResolvedValueOnce(null);

      const promise = updateUsersService.updateUserRole(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        "missing-old-role",
        "moderator",
      );

      await expect(promise).rejects.toBeInstanceOf(RoleNotFoundError);
      await expect(promise).rejects.toThrow(
        'The platform role "missing-old-role" was not found.',
      );

      expect(userRepository.getRoleId).toHaveBeenNthCalledWith(
        1,
        "moderator",
      );
      expect(userRepository.getRoleId).toHaveBeenNthCalledWith(
        2,
        "missing-old-role",
      );
      expect(userRepository.getUserRole).not.toHaveBeenCalled();
      expect(
        getPermissionService.checkRoleHierarchy,
      ).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(userUpdateRepository.updateUserRole).not.toHaveBeenCalled();
    });

    it("throws UserRoleAssignmentNotFoundError when the target's current role does not match the expected old role", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId
        .mockResolvedValueOnce(ACTOR_ROLE_ID)
        .mockResolvedValueOnce(TARGET_ROLE_ID);
      userRepository.getRoleId
        .mockResolvedValueOnce(NEW_ROLE_ID)
        .mockResolvedValueOnce(OLD_ROLE_ID);

      const promise = updateUsersService.updateUserRole(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        "customer",
        "moderator",
      );

      await expect(promise).rejects.toBeInstanceOf(
        UserRoleAssignmentNotFoundError,
      );

      expect(userRepository.getUserPlatformRoleId).toHaveBeenNthCalledWith(
        1,
        ACTOR_USER_ID,
      );
      expect(userRepository.getUserPlatformRoleId).toHaveBeenNthCalledWith(
        2,
        TARGET_USER_ID,
      );
      expect(userRepository.getRoleId).toHaveBeenNthCalledWith(
        1,
        "moderator",
      );
      expect(userRepository.getRoleId).toHaveBeenNthCalledWith(
        2,
        "customer",
      );
      expect(userRepository.getUserRole).not.toHaveBeenCalled();
      expect(
        getPermissionService.checkRoleHierarchy,
      ).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(userUpdateRepository.updateUserRole).not.toHaveBeenCalled();
    });

    it("throws UserRoleAssignmentNotFoundError when the role assignment record cannot be found", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId
        .mockResolvedValueOnce(ACTOR_ROLE_ID)
        .mockResolvedValueOnce(TARGET_ROLE_ID);
      userRepository.getRoleId
        .mockResolvedValueOnce(NEW_ROLE_ID)
        .mockResolvedValueOnce(TARGET_ROLE_ID);
      userRepository.getUserRole.mockResolvedValue(null);

      const promise = updateUsersService.updateUserRole(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        "customer",
        "moderator",
      );

      await expect(promise).rejects.toBeInstanceOf(
        UserRoleAssignmentNotFoundError,
      );

      expect(userRepository.getUserRole).toHaveBeenCalledTimes(1);
      expect(userRepository.getUserRole).toHaveBeenCalledWith(
        TARGET_USER_ID,
        TARGET_ROLE_ID,
      );
      expect(
        getPermissionService.checkRoleHierarchy,
      ).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(userUpdateRepository.updateUserRole).not.toHaveBeenCalled();
    });

    it("propagates unexpected repository errors from the pre-transaction lookups", async () => {
      const databaseError = new Error("database unavailable");
      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId.mockRejectedValue(databaseError);

      const promise = updateUsersService.updateUserRole(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        "customer",
        "moderator",
      );

      await expect(promise).rejects.toBe(databaseError);

      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(userUpdateRepository.updateUserRole).not.toHaveBeenCalled();
    });

    it("throws ForbiddenError when the hierarchy check rejects the change", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId
        .mockResolvedValueOnce(ACTOR_ROLE_ID)
        .mockResolvedValueOnce(TARGET_ROLE_ID);
      userRepository.getRoleId
        .mockResolvedValueOnce(NEW_ROLE_ID)
        .mockResolvedValueOnce(TARGET_ROLE_ID);
      userRepository.getUserRole.mockResolvedValue(
        USER_ROLE_ASSIGNMENT_ID,
      );
      getPermissionService.checkRoleHierarchy.mockResolvedValue(false);

      const promise = updateUsersService.updateUserRole(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        "customer",
        "admin",
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);

      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.checkRoleHierarchy).toHaveBeenCalledTimes(1);
      expect(getPermissionService.checkRoleHierarchy).toHaveBeenCalledWith(
        ACTOR_ROLE_ID,
        NEW_ROLE_ID,
        TARGET_ROLE_ID,
      );
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(userUpdateRepository.updateUserRole).not.toHaveBeenCalled();
    });

    it("throws UserRoleUpdateError and rolls back when the update repository fails", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId
        .mockResolvedValueOnce(ACTOR_ROLE_ID)
        .mockResolvedValueOnce(TARGET_ROLE_ID);
      userRepository.getRoleId
        .mockResolvedValueOnce(NEW_ROLE_ID)
        .mockResolvedValueOnce(TARGET_ROLE_ID);
      userRepository.getUserRole.mockResolvedValue(
        USER_ROLE_ASSIGNMENT_ID,
      );
      getPermissionService.checkRoleHierarchy.mockResolvedValue(true);
      userUpdateRepository.updateUserRole.mockRejectedValue(
        new Error("write failed"),
      );

      const promise = updateUsersService.updateUserRole(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        "customer",
        "moderator",
      );

      await expect(promise).rejects.toBeInstanceOf(UserRoleUpdateError);

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(userUpdateRepository.updateUserRole).toHaveBeenCalledTimes(1);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("updates the existing role assignment and commits after all authorization checks", async () => {
      const updatedUserRole = buildUserRole();
      getPermissionService.getPermission.mockResolvedValue(true);
      getPermissionService.checkRoleHierarchy.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId
        .mockResolvedValueOnce(ACTOR_ROLE_ID)
        .mockResolvedValueOnce(TARGET_ROLE_ID);
      userRepository.getRoleId
        .mockResolvedValueOnce(NEW_ROLE_ID)
        .mockResolvedValueOnce(TARGET_ROLE_ID);
      userRepository.getUserRole.mockResolvedValue(
        USER_ROLE_ASSIGNMENT_ID,
      );
      userUpdateRepository.updateUserRole.mockResolvedValue(
        updatedUserRole,
      );

      const result = await updateUsersService.updateUserRole(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        "customer",
        "moderator",
      );

      expect(result).toBe(updatedUserRole);
      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(userRepository.getUserPlatformRoleId).toHaveBeenNthCalledWith(
        1,
        ACTOR_USER_ID,
      );
      expect(userRepository.getUserPlatformRoleId).toHaveBeenNthCalledWith(
        2,
        TARGET_USER_ID,
      );
      expect(userRepository.getRoleId).toHaveBeenNthCalledWith(
        1,
        "moderator",
      );
      expect(userRepository.getRoleId).toHaveBeenNthCalledWith(
        2,
        "customer",
      );
      expect(userRepository.getUserRole).toHaveBeenCalledWith(
        TARGET_USER_ID,
        TARGET_ROLE_ID,
      );
      expect(getPermissionService.checkRoleHierarchy).toHaveBeenCalledTimes(1);
      expect(getPermissionService.checkRoleHierarchy).toHaveBeenCalledWith(
        ACTOR_ROLE_ID,
        NEW_ROLE_ID,
        TARGET_ROLE_ID,
      );
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(userUpdateRepository.updateUserRole).toHaveBeenCalledTimes(1);
      expect(userUpdateRepository.updateUserRole).toHaveBeenCalledWith(
        USER_ROLE_ASSIGNMENT_ID,
        NEW_ROLE_ID,
        transaction,
      );
      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("uses an externally supplied transaction without committing or rolling it back", async () => {
      const updatedUserRole = buildUserRole();
      const externalCommit = jest.fn<() => Promise<void>>();
      externalCommit.mockResolvedValue(undefined);
      const externalRollback = jest.fn<() => Promise<void>>();
      externalRollback.mockResolvedValue(undefined);
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      getPermissionService.getPermission.mockResolvedValue(true);
      getPermissionService.checkRoleHierarchy.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId
        .mockResolvedValueOnce(ACTOR_ROLE_ID)
        .mockResolvedValueOnce(TARGET_ROLE_ID);
      userRepository.getRoleId
        .mockResolvedValueOnce(NEW_ROLE_ID)
        .mockResolvedValueOnce(TARGET_ROLE_ID);
      userRepository.getUserRole.mockResolvedValue(
        USER_ROLE_ASSIGNMENT_ID,
      );
      userUpdateRepository.updateUserRole.mockResolvedValue(
        updatedUserRole,
      );

      const result = await updateUsersService.updateUserRole(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        "customer",
        "moderator",
        externalTransaction,
      );

      expect(result).toBe(updatedUserRole);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(userUpdateRepository.updateUserRole).toHaveBeenCalledWith(
        USER_ROLE_ASSIGNMENT_ID,
        NEW_ROLE_ID,
        externalTransaction,
      );
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("propagates failures without rolling back an externally supplied transaction", async () => {
      const databaseError = new Error("write failed");
      const externalCommit = jest.fn<() => Promise<void>>();
      const externalRollback = jest.fn<() => Promise<void>>();
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      getPermissionService.getPermission.mockResolvedValue(true);
      getPermissionService.checkRoleHierarchy.mockResolvedValue(true);
      userRepository.getUserPlatformRoleId
        .mockResolvedValueOnce(ACTOR_ROLE_ID)
        .mockResolvedValueOnce(TARGET_ROLE_ID);
      userRepository.getRoleId
        .mockResolvedValueOnce(NEW_ROLE_ID)
        .mockResolvedValueOnce(TARGET_ROLE_ID);
      userRepository.getUserRole.mockResolvedValue(
        USER_ROLE_ASSIGNMENT_ID,
      );
      userUpdateRepository.updateUserRole.mockRejectedValue(databaseError);

      const promise = updateUsersService.updateUserRole(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        "customer",
        "moderator",
        externalTransaction,
      );

      await expect(promise).rejects.toBeInstanceOf(UserRoleUpdateError);

      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(userUpdateRepository.updateUserRole).toHaveBeenCalledWith(
        USER_ROLE_ASSIGNMENT_ID,
        NEW_ROLE_ID,
        externalTransaction,
      );
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });
  });
});
