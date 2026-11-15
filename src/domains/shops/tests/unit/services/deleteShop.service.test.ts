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
import { GetPermissionService } from "../../../../../../src/cross-cutting/authorization/service/getPermission.service";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../../../../../src/domains/users/errors/user.errors";
import {
  ShopDeletionError,
  ShopNotFoundError,
} from "../../../../../../src/domains/shops/errors/shop.errors";
import { DeleteShopsRepository } from "../../../../../../src/domains/shops/repositories/deleteShops.repository";
import type { GetOneShopResponse } from "../../../../../../src/domains/shops/response-schemas/getShops.schema";
import type { GetShopsService } from "../../../../../../src/domains/shops/services/getShops.service";
import { DeleteShopsService } from "../../../../../../src/domains/shops/services/deleteShops.service";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const OTHER_USER_ID = "10000000-0000-4000-8000-000000000003";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";

function buildShop(
  overrides: Partial<GetOneShopResponse> = {},
): GetOneShopResponse {
  return {
    id: SHOP_ID,
    display_name: "Zhantila Test Shop",
    description: "A test shop.",
    status: "unverified",
    is_closed: true,
    owner_id: USER_ID,
    created_at: new Date("2026-01-01T00:00:00.000Z"),
    updated_at: new Date("2026-01-02T00:00:00.000Z"),
    ...overrides,
  };
}

describe("DeleteShopsService", () => {
  let deleteShopsService: DeleteShopsService;
  let getShopsService: jest.Mocked<GetShopsService>;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let deleteShopsRepository: jest.Mocked<DeleteShopsRepository>;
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

    getShopsService = {
      getOneShop: jest.fn(),
      getAllShops: jest.fn(),
    } as unknown as jest.Mocked<GetShopsService>;

    getPermissionService = {
      getPermission: jest.fn(),
      checkRoleHierarchy: jest.fn(),
    } as unknown as jest.Mocked<GetPermissionService>;

    deleteShopsRepository = {
      deleteShop: jest.fn(),
    } as unknown as jest.Mocked<DeleteShopsRepository>;

    deleteShopsService = new DeleteShopsService(
      getPermissionService,
      getShopsService,
      deleteShopsRepository,
      sequelize as unknown as Sequelize,
    );

    getShopsService.getOneShop.mockResolvedValue(buildShop());
    getPermissionService.getPermission.mockResolvedValue(true);
    deleteShopsRepository.deleteShop.mockResolvedValue(true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("authorization", () => {
    it("denies a non-owner deleting another user's shop", async () => {
      getShopsService.getOneShop.mockResolvedValue(
        buildShop({ owner_id: OTHER_USER_ID }),
      );

      const promise = deleteShopsService.deleteShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(deleteShopsRepository.deleteShop).not.toHaveBeenCalled();
    });

    it("denies an owner without shop.delete_self permission", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = deleteShopsService.deleteShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.delete_self",
      );
      expect(deleteShopsRepository.deleteShop).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
    });

    it("does not call the repository when ownership fails", async () => {
      getShopsService.getOneShop.mockResolvedValue(
        buildShop({ owner_id: OTHER_USER_ID }),
      );

      const promise = deleteShopsService.deleteShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(deleteShopsRepository.deleteShop).not.toHaveBeenCalled();
    });

    it("does not call the repository when the RBAC permission fails", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = deleteShopsService.deleteShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(deleteShopsRepository.deleteShop).not.toHaveBeenCalled();
    });

    it("checks ownership before the RBAC permission", async () => {
      getShopsService.getOneShop.mockResolvedValue(
        buildShop({ owner_id: OTHER_USER_ID }),
      );

      const promise = deleteShopsService.deleteShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
    });

    it("throws UnauthorizedError when the user id is missing", async () => {
      const promise = deleteShopsService.deleteShop("", SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(UnauthorizedError);
      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
      expect(deleteShopsRepository.deleteShop).not.toHaveBeenCalled();
    });
  });

  describe("shop retrieval", () => {
    it("retrieves the shop using the requesting user and shop id", async () => {
      await deleteShopsService.deleteShop(USER_ID, SHOP_ID);

      expect(getShopsService.getOneShop).toHaveBeenCalledTimes(1);
      expect(getShopsService.getOneShop).toHaveBeenCalledWith(
        USER_ID,
        SHOP_ID,
      );
    });

    it("propagates the shop-not-found error", async () => {
      const notFoundError = new ShopNotFoundError();
      getShopsService.getOneShop.mockRejectedValue(notFoundError);

      const promise = deleteShopsService.deleteShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBe(notFoundError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(deleteShopsRepository.deleteShop).not.toHaveBeenCalled();
    });
  });

  describe("deletion result", () => {
    it("returns true when the repository deletes the shop", async () => {
      const result = await deleteShopsService.deleteShop(USER_ID, SHOP_ID);

      expect(result).toBe(true);
    });

    it("returns false when the repository reports no updated row", async () => {
      deleteShopsRepository.deleteShop.mockResolvedValue(false);

      const result = await deleteShopsService.deleteShop(USER_ID, SHOP_ID);

      expect(result).toBe(false);
      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("passes the correct shop id and transaction to the repository", async () => {
      await deleteShopsService.deleteShop(USER_ID, SHOP_ID);

      expect(deleteShopsRepository.deleteShop).toHaveBeenCalledWith(
        SHOP_ID,
        transaction,
      );
    });

    it("passes the correct user id and permission name to the permission service", async () => {
      await deleteShopsService.deleteShop(USER_ID, SHOP_ID);

      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.delete_self",
      );
    });

    it("wraps repository database errors in ShopDeletionError and preserves the cause", async () => {
      const databaseError = new Error("update failed");
      deleteShopsRepository.deleteShop.mockRejectedValue(databaseError);

      const promise = deleteShopsService.deleteShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(ShopDeletionError);
      await expect(promise).rejects.toMatchObject({
        code: "SHOP_DELETION_FAILED",
        cause: databaseError,
      });
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("does not double-wrap existing application errors", async () => {
      const notFoundError = new ShopNotFoundError();
      deleteShopsRepository.deleteShop.mockRejectedValue(notFoundError);

      const promise = deleteShopsService.deleteShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBe(notFoundError);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("transaction handling", () => {
    it("uses an externally supplied transaction without creating or managing one", async () => {
      const externalCommit = jest.fn<() => Promise<void>>();
      externalCommit.mockResolvedValue(undefined);
      const externalRollback = jest.fn<() => Promise<void>>();
      externalRollback.mockResolvedValue(undefined);
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      const result = await deleteShopsService.deleteShop(
        USER_ID,
        SHOP_ID,
        externalTransaction,
      );

      expect(result).toBe(true);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(deleteShopsRepository.deleteShop).toHaveBeenCalledWith(
        SHOP_ID,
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

      deleteShopsRepository.deleteShop.mockRejectedValue(
        new Error("update failed"),
      );

      const promise = deleteShopsService.deleteShop(
        USER_ID,
        SHOP_ID,
        externalTransaction,
      );

      await expect(promise).rejects.toBeInstanceOf(ShopDeletionError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
    });

    it("creates, uses, and commits an internal transaction on success", async () => {
      await deleteShopsService.deleteShop(USER_ID, SHOP_ID);

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(deleteShopsRepository.deleteShop).toHaveBeenCalledWith(
        SHOP_ID,
        transaction,
      );
      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("rolls back an internal transaction on failure", async () => {
      deleteShopsRepository.deleteShop.mockRejectedValue(
        new Error("update failed"),
      );

      const promise = deleteShopsService.deleteShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(ShopDeletionError);
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });
  });
});
