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
  UserNotFoundError,
} from "../../../../../../src/domains/users/errors/user.errors";
import type { GetUsersService } from "../../../../../../src/domains/users/services/getUsers.service";
import { ShopCreationError } from "../../../../../../src/domains/shops/errors/shop.errors";
import { CreateShopsRepository } from "../../../../../../src/domains/shops/repositories/createShops.repository";
import type { CreateShop } from "../../../../../../src/domains/shops/request-schemas/createShop.schema";
import { CreateShopsService } from "../../../../../../src/domains/shops/services/createShops.service";
import type { CreateShopResult } from "../../../../../../src/domains/shops/types/createShop.type";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const OTHER_USER_ID = "10000000-0000-4000-8000-000000000003";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";
const FORBIDDEN_MESSAGE =
  "You do not have permission to perform this action.";

function buildPayload(overrides: Partial<CreateShop> = {}): CreateShop {
  return {
    display_name: "Zhantila Test Shop",
    description: "A test shop.",
    status: "unverified",
    is_closed: true,
    owner_id: USER_ID,
    ...overrides,
  };
}

function buildShop(overrides: Partial<CreateShopResult> = {}): CreateShopResult {
  return {
    id: SHOP_ID,
    displayName: "Zhantila Test Shop",
    description: "A test shop.",
    status: "unverified",
    isClosed: true,
    ownerId: USER_ID,
    deletedAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-02T00:00:00.000Z"),
    ...overrides,
  };
}

describe("CreateShopsService", () => {
  let createShopsService: CreateShopsService;
  let createShopsRepository: jest.Mocked<CreateShopsRepository>;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let getUsersService: jest.Mocked<GetUsersService>;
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

    createShopsRepository = {
      createShop: jest.fn(),
    } as unknown as jest.Mocked<CreateShopsRepository>;

    getPermissionService = {
      getPermission: jest.fn(),
      checkRoleHierarchy: jest.fn(),
    } as unknown as jest.Mocked<GetPermissionService>;

    getUsersService = {
      getOneUser: jest.fn(),
      getAllUsers: jest.fn(),
    } as unknown as jest.Mocked<GetUsersService>;

    createShopsService = new CreateShopsService(
      createShopsRepository,
      getPermissionService,
      getUsersService,
      sequelize as unknown as Sequelize,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("permission checks", () => {
    it("checks shop.create with the requesting user when isSelf is false", async () => {
      const payload = buildPayload();
      const shop = buildShop();
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersService.getOneUser.mockResolvedValue({} as never);
      createShopsRepository.createShop.mockResolvedValue(shop);

      const result = await createShopsService.createShop(
        USER_ID,
        payload,
        undefined,
        false,
      );

      expect(result).toBe(shop);
      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.create",
      );
      expect(getUsersService.getOneUser).toHaveBeenCalledWith(
        USER_ID,
        USER_ID,
        false,
        true,
        transaction,
      );
      expect(createShopsRepository.createShop).toHaveBeenCalledWith(
        payload,
        transaction,
      );
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("checks shop.create when isSelf is omitted", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = createShopsService.createShop(
        USER_ID,
        buildPayload(),
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.create",
      );
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(getUsersService.getOneUser).not.toHaveBeenCalled();
      expect(createShopsRepository.createShop).not.toHaveBeenCalled();
    });

    it("skips the shop.create permission check when isSelf is true", async () => {
      const payload = buildPayload({ owner_id: USER_ID });
      const shop = buildShop();
      getUsersService.getOneUser.mockResolvedValue({} as never);
      createShopsRepository.createShop.mockResolvedValue(shop);

      const result = await createShopsService.createShop(
        USER_ID,
        payload,
        undefined,
        true,
      );

      expect(result).toBe(shop);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(getUsersService.getOneUser).toHaveBeenCalledWith(
        USER_ID,
        USER_ID,
        false,
        true,
        transaction,
      );
      expect(createShopsRepository.createShop).toHaveBeenCalledWith(
        payload,
        transaction,
      );
    });

    it("throws ForbiddenError without creating a transaction or shop when permission is denied", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = createShopsService.createShop(
        USER_ID,
        buildPayload(),
        undefined,
        false,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      await expect(promise).rejects.toThrow(FORBIDDEN_MESSAGE);

      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(getUsersService.getOneUser).not.toHaveBeenCalled();
      expect(createShopsRepository.createShop).not.toHaveBeenCalled();
    });

    it("propagates permission service failures before any transaction work", async () => {
      const permissionError = new Error("permission store unavailable");
      getPermissionService.getPermission.mockRejectedValue(permissionError);

      const promise = createShopsService.createShop(
        USER_ID,
        buildPayload(),
      );

      await expect(promise).rejects.toBe(permissionError);

      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(getUsersService.getOneUser).not.toHaveBeenCalled();
      expect(createShopsRepository.createShop).not.toHaveBeenCalled();
    });
  });

  describe("self-creation ownership", () => {
    it("rejects self creation when owner_id does not match the authenticated user", async () => {
      const payload = buildPayload({ owner_id: OTHER_USER_ID });

      const promise = createShopsService.createShop(
        USER_ID,
        payload,
        undefined,
        true,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      await expect(promise).rejects.toThrow(
        "You cannot create a shop for another user.",
      );

      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(getUsersService.getOneUser).not.toHaveBeenCalled();
      expect(createShopsRepository.createShop).not.toHaveBeenCalled();
    });

    it("does not call the repository when self ownership validation fails", async () => {
      const promise = createShopsService.createShop(
        USER_ID,
        buildPayload({ owner_id: OTHER_USER_ID }),
        undefined,
        true,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(createShopsRepository.createShop).not.toHaveBeenCalled();
    });
  });

  describe("user existence", () => {
    it("verifies the requesting user through GetUsersService", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersService.getOneUser.mockResolvedValue({} as never);
      createShopsRepository.createShop.mockResolvedValue(buildShop());

      await createShopsService.createShop(
        USER_ID,
        buildPayload(),
        undefined,
        false,
      );

      expect(getUsersService.getOneUser).toHaveBeenCalledTimes(1);
      expect(getUsersService.getOneUser).toHaveBeenCalledWith(
        USER_ID,
        USER_ID,
        false,
        true,
        transaction,
      );
    });

    it("propagates UserNotFoundError and does not create the shop", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersService.getOneUser.mockRejectedValue(new UserNotFoundError());

      const promise = createShopsService.createShop(
        USER_ID,
        buildPayload(),
        undefined,
        false,
      );

      await expect(promise).rejects.toBeInstanceOf(UserNotFoundError);

      expect(createShopsRepository.createShop).not.toHaveBeenCalled();
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("wraps unexpected user lookup failures as ShopCreationError", async () => {
      const databaseError = new Error("user lookup failed");
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersService.getOneUser.mockRejectedValue(databaseError);

      const promise = createShopsService.createShop(
        USER_ID,
        buildPayload(),
        undefined,
        false,
      );

      await expect(promise).rejects.toBeInstanceOf(ShopCreationError);
      await expect(promise).rejects.toMatchObject({
        code: "SHOP_CREATION_FAILED",
        cause: databaseError,
      });

      expect(createShopsRepository.createShop).not.toHaveBeenCalled();
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });
  });

  describe("repository interaction", () => {
    beforeEach(() => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersService.getOneUser.mockResolvedValue({} as never);
    });

    it("passes the validated payload and transaction to the repository", async () => {
      const payload = buildPayload({ is_closed: false });
      const shop = buildShop({ isClosed: false });
      createShopsRepository.createShop.mockResolvedValue(shop);

      const result = await createShopsService.createShop(
        USER_ID,
        payload,
      );

      expect(result).toBe(shop);
      expect(createShopsRepository.createShop).toHaveBeenCalledWith(
        payload,
        transaction,
      );
    });

    it("wraps repository database errors in ShopCreationError and preserves the cause", async () => {
      const databaseError = new Error("insert failed");
      createShopsRepository.createShop.mockRejectedValue(databaseError);

      const promise = createShopsService.createShop(
        USER_ID,
        buildPayload(),
      );

      await expect(promise).rejects.toBeInstanceOf(ShopCreationError);
      await expect(promise).rejects.toMatchObject({
        code: "SHOP_CREATION_FAILED",
        cause: databaseError,
      });

      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    
  });

  describe("transaction handling", () => {
    it("uses an externally supplied transaction without creating, committing, or rolling it back", async () => {
      const externalCommit = jest.fn<() => Promise<void>>();
      externalCommit.mockResolvedValue(undefined);
      const externalRollback = jest.fn<() => Promise<void>>();
      externalRollback.mockResolvedValue(undefined);
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;
      const payload = buildPayload();
      const shop = buildShop();

      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersService.getOneUser.mockResolvedValue({} as never);
      createShopsRepository.createShop.mockResolvedValue(shop);

      const result = await createShopsService.createShop(
        USER_ID,
        payload,
        externalTransaction,
        false,
      );

      expect(result).toBe(shop);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(getUsersService.getOneUser).toHaveBeenCalledWith(
        USER_ID,
        USER_ID,
        false,
        true,
        externalTransaction,
      );
      expect(createShopsRepository.createShop).toHaveBeenCalledWith(
        payload,
        externalTransaction,
      );
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("does not roll back an externally supplied transaction when creation fails", async () => {
      const databaseError = new Error("insert failed");
      const externalCommit = jest.fn<() => Promise<void>>();
      const externalRollback = jest.fn<() => Promise<void>>();
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersService.getOneUser.mockResolvedValue({} as never);
      createShopsRepository.createShop.mockRejectedValue(databaseError);

      const promise = createShopsService.createShop(
        USER_ID,
        buildPayload(),
        externalTransaction,
        false,
      );

      await expect(promise).rejects.toBeInstanceOf(ShopCreationError);

      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(createShopsRepository.createShop).toHaveBeenCalledWith(
        expect.any(Object),
        externalTransaction,
      );
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("does not roll back an external transaction when the user check fails", async () => {
      const externalCommit = jest.fn<() => Promise<void>>();
      const externalRollback = jest.fn<() => Promise<void>>();
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersService.getOneUser.mockRejectedValue(new UserNotFoundError());

      const promise = createShopsService.createShop(
        USER_ID,
        buildPayload(),
        externalTransaction,
        false,
      );

      await expect(promise).rejects.toBeInstanceOf(UserNotFoundError);

      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
      expect(createShopsRepository.createShop).not.toHaveBeenCalled();
    });

    it("creates, uses, and commits an internal transaction on success", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersService.getOneUser.mockResolvedValue({} as never);
      createShopsRepository.createShop.mockResolvedValue(buildShop());

      await createShopsService.createShop(USER_ID, buildPayload());

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(getUsersService.getOneUser).toHaveBeenCalledWith(
        USER_ID,
        USER_ID,
        false,
        true,
        transaction,
      );
      expect(createShopsRepository.createShop).toHaveBeenCalledWith(
        expect.any(Object),
        transaction,
      );
      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("rolls back an internal transaction on failure", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersService.getOneUser.mockResolvedValue({} as never);
      createShopsRepository.createShop.mockRejectedValue(
        new Error("insert failed"),
      );

      const promise = createShopsService.createShop(
        USER_ID,
        buildPayload(),
      );

      await expect(promise).rejects.toBeInstanceOf(ShopCreationError);

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("does not create a transaction when permission is denied", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = createShopsService.createShop(
        USER_ID,
        buildPayload(),
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);

      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });
  });
});
