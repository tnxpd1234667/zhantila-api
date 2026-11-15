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
import type { GetPermissionService } from "../../../../../../cross-cutting/authorization/service/getPermission.service";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../../../../../domains/users/errors/user.errors";
import { ShopFollowDeletionError } from "../../../errors/shopFollow.errors";
import type { DeleteShopFollowsRepository } from "../../../repositories/deleteShopFollows.repository";
import type { GetShopFollowingsService } from "../../../services/getShopFollowings.service";
import { DeleteShopFollowsService } from "../../../services/deleteShopFollows.service";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";

describe("DeleteShopFollowsService", () => {
  let deleteShopFollowsService: DeleteShopFollowsService;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let getShopFollowsService: jest.Mocked<GetShopFollowingsService>;
  let deleteShopFollowsRepository: jest.Mocked<DeleteShopFollowsRepository>;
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
    getPermissionService.getPermission.mockResolvedValue(true);

    getShopFollowsService = {
      isUserFollowing: jest.fn(),
    } as unknown as jest.Mocked<GetShopFollowingsService>;
    getShopFollowsService.isUserFollowing.mockResolvedValue(true);

    deleteShopFollowsRepository = {
      removeShopFollow: jest.fn(),
    } as unknown as jest.Mocked<DeleteShopFollowsRepository>;

    deleteShopFollowsService = new DeleteShopFollowsService(
      getPermissionService,
      getShopFollowsService,
      deleteShopFollowsRepository,
      sequelize as unknown as Sequelize,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("removeShopFollow", () => {
    it("throws UnauthorizedError when the authenticated user id is missing", async () => {
      const promise = deleteShopFollowsService.removeShopFollow("", SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(UnauthorizedError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(
        deleteShopFollowsRepository.removeShopFollow,
      ).not.toHaveBeenCalled();
    });

    it("removes only the authenticated user's relationship with the shop", async () => {
      deleteShopFollowsRepository.removeShopFollow.mockResolvedValue(true);

      await deleteShopFollowsService.removeShopFollow(USER_ID, SHOP_ID);

      expect(
        deleteShopFollowsRepository.removeShopFollow,
      ).toHaveBeenCalledTimes(1);
      expect(
        deleteShopFollowsRepository.removeShopFollow,
      ).toHaveBeenCalledWith(USER_ID, SHOP_ID, transaction);
    });

    it("returns true when the repository deletes the relationship", async () => {
      deleteShopFollowsRepository.removeShopFollow.mockResolvedValue(true);

      const result = await deleteShopFollowsService.removeShopFollow(
        USER_ID,
        SHOP_ID,
      );

      expect(result).toBe(true);
    });

    it("returns false when no matching relationship existed and still commits", async () => {
      deleteShopFollowsRepository.removeShopFollow.mockResolvedValue(false);

      const result = await deleteShopFollowsService.removeShopFollow(
        USER_ID,
        SHOP_ID,
      );

      expect(result).toBe(false);
      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("creates, uses, and commits an internal transaction on success", async () => {
      deleteShopFollowsRepository.removeShopFollow.mockResolvedValue(true);

      await deleteShopFollowsService.removeShopFollow(USER_ID, SHOP_ID);

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("rolls back an internal transaction on failure", async () => {
      deleteShopFollowsRepository.removeShopFollow.mockRejectedValue(
        new Error("delete failed"),
      );

      const promise = deleteShopFollowsService.removeShopFollow(
        USER_ID,
        SHOP_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(ShopFollowDeletionError);
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("wraps repository database errors in ShopFollowDeletionError and preserves the cause", async () => {
      const databaseError = new Error("delete failed");
      deleteShopFollowsRepository.removeShopFollow.mockRejectedValue(
        databaseError,
      );

      const promise = deleteShopFollowsService.removeShopFollow(
        USER_ID,
        SHOP_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(ShopFollowDeletionError);
      await expect(promise).rejects.toMatchObject({
        code: "SHOP_FOLLOW_DELETION_FAILED",
        cause: databaseError,
      });
    });

    it("uses an externally supplied transaction without creating, committing, or rolling it back", async () => {
      const externalCommit = jest.fn<() => Promise<void>>();
      externalCommit.mockResolvedValue(undefined);
      const externalRollback = jest.fn<() => Promise<void>>();
      externalRollback.mockResolvedValue(undefined);
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      deleteShopFollowsRepository.removeShopFollow.mockResolvedValue(true);

      const result = await deleteShopFollowsService.removeShopFollow(
        USER_ID,
        SHOP_ID,
        externalTransaction,
      );

      expect(result).toBe(true);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(
        deleteShopFollowsRepository.removeShopFollow,
      ).toHaveBeenCalledWith(USER_ID, SHOP_ID, externalTransaction);
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("does not roll back an externally supplied transaction when deletion fails", async () => {
      const externalCommit = jest.fn<() => Promise<void>>();
      const externalRollback = jest.fn<() => Promise<void>>();
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      deleteShopFollowsRepository.removeShopFollow.mockRejectedValue(
        new Error("delete failed"),
      );

      const promise = deleteShopFollowsService.removeShopFollow(
        USER_ID,
        SHOP_ID,
        externalTransaction,
      );

      await expect(promise).rejects.toBeInstanceOf(ShopFollowDeletionError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
    });

    it("checks ownership through GetShopFollowingsService with the user and shop ids", async () => {
      deleteShopFollowsRepository.removeShopFollow.mockResolvedValue(true);

      await deleteShopFollowsService.removeShopFollow(USER_ID, SHOP_ID);

      expect(getShopFollowsService.isUserFollowing).toHaveBeenCalledTimes(1);
      expect(getShopFollowsService.isUserFollowing).toHaveBeenCalledWith(
        USER_ID,
        SHOP_ID,
      );
    });

    it("checks shop.delete_self permission when the user owns the relationship", async () => {
      getShopFollowsService.isUserFollowing.mockResolvedValue(true);
      deleteShopFollowsRepository.removeShopFollow.mockResolvedValue(true);

      await deleteShopFollowsService.removeShopFollow(USER_ID, SHOP_ID);

      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.delete_self",
      );
    });

    it("throws ForbiddenError and skips deletion when the user does not own the relationship", async () => {
      getShopFollowsService.isUserFollowing.mockResolvedValue(false);
      getPermissionService.getPermission.mockResolvedValue(true);
      deleteShopFollowsRepository.removeShopFollow.mockResolvedValue(true);

      const promise = deleteShopFollowsService.removeShopFollow(
        USER_ID,
        SHOP_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(
        deleteShopFollowsRepository.removeShopFollow,
      ).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
    });

    it("throws ForbiddenError and skips deletion when the user owns the relationship but shop.delete_self is denied", async () => {
      getShopFollowsService.isUserFollowing.mockResolvedValue(true);
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = deleteShopFollowsService.removeShopFollow(
        USER_ID,
        SHOP_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(
        deleteShopFollowsRepository.removeShopFollow,
      ).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
    });
  });
});
