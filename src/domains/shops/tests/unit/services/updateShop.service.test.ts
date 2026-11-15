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
  ShopNotFoundError,
  ShopUpdateError,
} from "../../../../../../src/domains/shops/errors/shop.errors";
import { UpdateShopsRepository } from "../../../../../../src/domains/shops/repositories/updateShops.repository";
import {
  updateShopSchema,
  type UpdateShop,
} from "../../../../../../src/domains/shops/request-schemas/updateShops.schema";
import type { GetOneShopResponse } from "../../../../../../src/domains/shops/response-schemas/getShops.schema";
import type { GetShopsService } from "../../../../../../src/domains/shops/services/getShops.service";
import { UpdateShopsService } from "../../../../../../src/domains/shops/services/updateShops.service";
import type { UpdateShopResult } from "../../../../../../src/domains/shops/types/updateShop.type";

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

function buildUpdatedShop(
  overrides: Partial<UpdateShopResult> = {},
): UpdateShopResult {
  return {
    id: SHOP_ID,
    display_name: "Updated Shop",
    description: "Updated description.",
    status: "verified",
    is_closed: false,
    owner_id: USER_ID,
    created_at: new Date("2026-01-01T00:00:00.000Z"),
    updated_at: new Date("2026-01-03T00:00:00.000Z"),
    ...overrides,
  };
}

describe("UpdateShopsService", () => {
  let updateShopsService: UpdateShopsService;
  let getShopsService: jest.Mocked<GetShopsService>;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let updateShopsRepository: jest.Mocked<UpdateShopsRepository>;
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

    updateShopsRepository = {
      updateShop: jest.fn(),
    } as unknown as jest.Mocked<UpdateShopsRepository>;

    updateShopsService = new UpdateShopsService(
      getPermissionService,
      getShopsService,
      updateShopsRepository,
      sequelize as unknown as Sequelize,
    );

    getShopsService.getOneShop.mockResolvedValue(buildShop());
    getPermissionService.getPermission.mockResolvedValue(true);
    updateShopsRepository.updateShop.mockResolvedValue(buildUpdatedShop());
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("payload handling", () => {
    it("updates display_name independently", async () => {
      const payload: UpdateShop = { display_name: "Renamed Shop" };

      await updateShopsService.updateShop(USER_ID, SHOP_ID, payload);

      expect(updateShopsRepository.updateShop).toHaveBeenCalledWith(
        SHOP_ID,
        payload,
        transaction,
      );
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.update_self",
      );
    });

    it("updates description independently", async () => {
      const payload: UpdateShop = { description: "New description." };

      await updateShopsService.updateShop(USER_ID, SHOP_ID, payload);

      expect(updateShopsRepository.updateShop).toHaveBeenCalledWith(
        SHOP_ID,
        payload,
        transaction,
      );
    });

    it("updates is_closed independently", async () => {
      const payload: UpdateShop = { is_closed: false };

      await updateShopsService.updateShop(USER_ID, SHOP_ID, payload);

      expect(updateShopsRepository.updateShop).toHaveBeenCalledWith(
        SHOP_ID,
        payload,
        transaction,
      );
    });

    it("updates status independently without requiring ownership or shop.update_self", async () => {
      getShopsService.getOneShop.mockResolvedValue(
        buildShop({ owner_id: OTHER_USER_ID }),
      );
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permissionName) =>
          permissionName === "shop.status_change",
      );
      const payload: UpdateShop = { status: "verified" };

      await updateShopsService.updateShop(USER_ID, SHOP_ID, payload);

      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.status_change",
      );
      expect(getPermissionService.getPermission).not.toHaveBeenCalledWith(
        USER_ID,
        "shop.update_self",
      );
      expect(updateShopsRepository.updateShop).toHaveBeenCalledWith(
        SHOP_ID,
        payload,
        transaction,
      );
    });

    it("handles different combinations of attributes", async () => {
      const payload: UpdateShop = {
        display_name: "Combined Shop",
        is_closed: false,
        status: "partner",
      };

      await updateShopsService.updateShop(USER_ID, SHOP_ID, payload);

      expect(updateShopsRepository.updateShop).toHaveBeenCalledWith(
        SHOP_ID,
        payload,
        transaction,
      );
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.status_change",
      );
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.update_self",
      );
    });

    it("forwards only the provided attributes to the repository", async () => {
      const payload: UpdateShop = { display_name: "Only This Field" };

      await updateShopsService.updateShop(USER_ID, SHOP_ID, payload);

      const forwardedPayload = updateShopsRepository.updateShop.mock
        .calls[0][1];

      expect(forwardedPayload).toEqual({ display_name: "Only This Field" });
      expect(forwardedPayload).not.toHaveProperty("description");
      expect(forwardedPayload).not.toHaveProperty("status");
      expect(forwardedPayload).not.toHaveProperty("is_closed");
    });

    it("does not introduce null values for omitted attributes", async () => {
      const payload: UpdateShop = { is_closed: true };

      await updateShopsService.updateShop(USER_ID, SHOP_ID, payload);

      const forwardedPayload = updateShopsRepository.updateShop.mock
        .calls[0][1];

      expect(Object.values(forwardedPayload)).not.toContain(null);
      expect(forwardedPayload).toEqual({ is_closed: true });
    });

    it("rejects an explicit null description through the request schema", () => {
      const result = updateShopSchema.safeParse({ description: null });

      expect(result.success).toBe(false);
    });

    it("rejects an empty update payload through the request schema", () => {
      const result = updateShopSchema.safeParse({});

      expect(result.success).toBe(false);
    });
  });

  describe("authorization", () => {
    it("denies a non-owner updating ordinary shop attributes", async () => {
      getShopsService.getOneShop.mockResolvedValue(
        buildShop({ owner_id: OTHER_USER_ID }),
      );

      const promise = updateShopsService.updateShop(USER_ID, SHOP_ID, {
        display_name: "Hijacked Shop",
      });

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalledWith(
        USER_ID,
        "shop.update_self",
      );
      expect(updateShopsRepository.updateShop).not.toHaveBeenCalled();
    });

    it("denies an owner without shop.update_self permission", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = updateShopsService.updateShop(USER_ID, SHOP_ID, {
        description: "Updated description.",
      });

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.update_self",
      );
      expect(updateShopsRepository.updateShop).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
    });

    it("denies a user without shop.status_change permission", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = updateShopsService.updateShop(USER_ID, SHOP_ID, {
        status: "verified",
      });

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.status_change",
      );
      expect(updateShopsRepository.updateShop).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
    });

    it("does not require shop.status_change for a non-status update", async () => {
      await updateShopsService.updateShop(USER_ID, SHOP_ID, {
        display_name: "Only Renamed",
      });

      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.update_self",
      );
      expect(getPermissionService.getPermission).not.toHaveBeenCalledWith(
        USER_ID,
        "shop.status_change",
      );
    });

    it("requires both permission paths for a combined payload", async () => {
      await updateShopsService.updateShop(USER_ID, SHOP_ID, {
        display_name: "Updated Shop",
        status: "verified",
      });

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.status_change",
      );
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.update_self",
      );
      expect(updateShopsRepository.updateShop).toHaveBeenCalledTimes(1);
    });

    it("prevents the update when the status permission path fails", async () => {
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permissionName) =>
          permissionName === "shop.update_self",
      );

      const promise = updateShopsService.updateShop(USER_ID, SHOP_ID, {
        display_name: "Updated Shop",
        status: "verified",
      });

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(updateShopsRepository.updateShop).not.toHaveBeenCalled();
    });

    it("prevents the update when the ownership/update_self path fails", async () => {
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permissionName) =>
          permissionName === "shop.status_change",
      );

      const promise = updateShopsService.updateShop(USER_ID, SHOP_ID, {
        display_name: "Updated Shop",
        status: "verified",
      });

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.update_self",
      );
      expect(updateShopsRepository.updateShop).not.toHaveBeenCalled();
    });
  });

  describe("shop retrieval", () => {
    it("retrieves the shop using the requesting user and shop id", async () => {
      await updateShopsService.updateShop(USER_ID, SHOP_ID, {
        is_closed: false,
      });

      expect(getShopsService.getOneShop).toHaveBeenCalledTimes(1);
      expect(getShopsService.getOneShop).toHaveBeenCalledWith(
        USER_ID,
        SHOP_ID,
      );
    });

    it("propagates the shop-not-found error", async () => {
      const notFoundError = new ShopNotFoundError();
      getShopsService.getOneShop.mockRejectedValue(notFoundError);

      const promise = updateShopsService.updateShop(USER_ID, SHOP_ID, {
        display_name: "Updated Shop",
      });

      await expect(promise).rejects.toBe(notFoundError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(updateShopsRepository.updateShop).not.toHaveBeenCalled();
    });
  });

  describe("successful execution", () => {
    it("returns the updated shop attributes from the repository", async () => {
      const updatedShop = buildUpdatedShop();
      updateShopsRepository.updateShop.mockResolvedValue(updatedShop);

      const result = await updateShopsService.updateShop(
        USER_ID,
        SHOP_ID,
        { display_name: "Updated Shop" },
      );

      expect(result).toBe(updatedShop);
    });

    it("passes the shop id, payload, and transaction to the repository", async () => {
      const payload: UpdateShop = {
        display_name: "Updated Shop",
        description: "Updated description.",
        is_closed: false,
      };

      await updateShopsService.updateShop(USER_ID, SHOP_ID, payload);

      expect(updateShopsRepository.updateShop).toHaveBeenCalledWith(
        SHOP_ID,
        payload,
        transaction,
      );
    });

    it("throws UnauthorizedError when the user id is missing", async () => {
      const promise = updateShopsService.updateShop("", SHOP_ID, {
        display_name: "Updated Shop",
      });

      await expect(promise).rejects.toBeInstanceOf(UnauthorizedError);
      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
      expect(updateShopsRepository.updateShop).not.toHaveBeenCalled();
    });

    it("wraps repository database errors in ShopUpdateError and preserves the cause", async () => {
      const databaseError = new Error("update failed");
      updateShopsRepository.updateShop.mockRejectedValue(databaseError);

      const promise = updateShopsService.updateShop(USER_ID, SHOP_ID, {
        display_name: "Updated Shop",
      });

      await expect(promise).rejects.toBeInstanceOf(ShopUpdateError);
      await expect(promise).rejects.toMatchObject({
        code: "SHOP_UPDATE_FAILED",
        cause: databaseError,
      });
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("does not double-wrap existing application errors", async () => {
      const notFoundError = new ShopNotFoundError();
      updateShopsRepository.updateShop.mockRejectedValue(notFoundError);

      const promise = updateShopsService.updateShop(USER_ID, SHOP_ID, {
        display_name: "Updated Shop",
      });

      await expect(promise).rejects.toBe(notFoundError);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
    });

    it("throws ShopNotFoundError and rolls back when the repository updates no row", async () => {
      updateShopsRepository.updateShop.mockResolvedValue(null);

      const promise = updateShopsService.updateShop(USER_ID, SHOP_ID, {
        display_name: "Updated Shop",
      });

      await expect(promise).rejects.toBeInstanceOf(ShopNotFoundError);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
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

      const result = await updateShopsService.updateShop(
        USER_ID,
        SHOP_ID,
        { display_name: "Updated Shop" },
        externalTransaction,
      );

      expect(result).toEqual(buildUpdatedShop());
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(updateShopsRepository.updateShop).toHaveBeenCalledWith(
        SHOP_ID,
        { display_name: "Updated Shop" },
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

      updateShopsRepository.updateShop.mockRejectedValue(
        new Error("update failed"),
      );

      const promise = updateShopsService.updateShop(
        USER_ID,
        SHOP_ID,
        { display_name: "Updated Shop" },
        externalTransaction,
      );

      await expect(promise).rejects.toBeInstanceOf(ShopUpdateError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
    });

    it("creates, uses, and commits an internal transaction on success", async () => {
      await updateShopsService.updateShop(USER_ID, SHOP_ID, {
        display_name: "Updated Shop",
      });

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(updateShopsRepository.updateShop).toHaveBeenCalledWith(
        SHOP_ID,
        { display_name: "Updated Shop" },
        transaction,
      );
      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("rolls back an internal transaction on failure", async () => {
      updateShopsRepository.updateShop.mockRejectedValue(
        new Error("update failed"),
      );

      const promise = updateShopsService.updateShop(USER_ID, SHOP_ID, {
        display_name: "Updated Shop",
      });

      await expect(promise).rejects.toBeInstanceOf(ShopUpdateError);
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });
  });
});
