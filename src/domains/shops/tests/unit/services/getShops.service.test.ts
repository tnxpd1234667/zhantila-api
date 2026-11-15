import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import { GetPermissionService } from "../../../../../../src/cross-cutting/authorization/service/getPermission.service";
import {
  ForbiddenError,
  UserNotFoundError,
} from "../../../../../../src/domains/users/errors/user.errors";
import type { GetUsersService } from "../../../../../../src/domains/users/services/getUsers.service";
import {
  ShopNotFoundError,
  ShopReadError,
} from "../../../../../../src/domains/shops/errors/shop.errors";
import { GetShopsRepository } from "../../../../../../src/domains/shops/repositories/getShops.repository";
import type { GetOneShopResponse } from "../../../../../../src/domains/shops/response-schemas/getShops.schema";
import { GetShopsService } from "../../../../../../src/domains/shops/services/getShops.service";
import type { GetAllShopsParams } from "../../../../../../src/domains/shops/types/getShops.type";
import type { Shops } from "../../../../../../src/Infrastructure/postgres-sequelize/models/Shops";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const OTHER_USER_ID = "10000000-0000-4000-8000-000000000003";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";
const FORBIDDEN_MESSAGE =
  "You do not have permission to perform this action.";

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

function buildParams(
  overrides: Partial<GetAllShopsParams> = {},
): GetAllShopsParams {
  return {
    limit: 10,
    page: 1,
    order: "desc",
    ...overrides,
  };
}

function buildShopModel(
  overrides: Partial<{ id: string; displayName: string }> = {},
): Shops {
  return {
    id: SHOP_ID,
    displayName: "Zhantila Test Shop",
    ...overrides,
  } as unknown as Shops;
}

describe("GetShopsService", () => {
  let getShopsService: GetShopsService;
  let getShopsRepository: jest.Mocked<GetShopsRepository>;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let getUsersService: jest.Mocked<GetUsersService>;
  let transaction: Transaction;

  beforeEach(() => {
    transaction = { id: "transaction" } as unknown as Transaction;

    getShopsRepository = {
      getOneShop: jest.fn(),
      getAllShops: jest.fn(),
      getShopsByIds: jest.fn(),
    } as unknown as jest.Mocked<GetShopsRepository>;

    getPermissionService = {
      getPermission: jest.fn(),
      checkRoleHierarchy: jest.fn(),
    } as unknown as jest.Mocked<GetPermissionService>;

    getUsersService = {
      getOneUser: jest.fn(),
      getAllUsers: jest.fn(),
    } as unknown as jest.Mocked<GetUsersService>;

    getShopsService = new GetShopsService(
      getShopsRepository,
      getPermissionService,
      getUsersService,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("getAllShops", () => {
    it("calls the repository with all optional filters when provided", async () => {
      const params = buildParams({
        limit: 25,
        page: 2,
        order: "asc",
        ownerId: OTHER_USER_ID,
        status: "verified",
        isClosed: false,
      });
      const shops = [buildShop()];
      getShopsRepository.getAllShops.mockResolvedValue(shops);

      const result = await getShopsService.getAllShops(params);

      expect(result).toBe(shops);
      expect(getShopsRepository.getAllShops).toHaveBeenCalledTimes(1);
      expect(getShopsRepository.getAllShops).toHaveBeenCalledWith(
        params,
        undefined,
      );
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(getUsersService.getOneUser).not.toHaveBeenCalled();
    });

    it("calls the repository when no optional filters are provided", async () => {
      const params = buildParams();
      getShopsRepository.getAllShops.mockResolvedValue([]);

      await getShopsService.getAllShops(params);

      expect(getShopsRepository.getAllShops).toHaveBeenCalledWith(
        params,
        undefined,
      );
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(getUsersService.getOneUser).not.toHaveBeenCalled();
    });

    it("passes the ownerId filter independently", async () => {
      const params = buildParams({ ownerId: OTHER_USER_ID });
      getShopsRepository.getAllShops.mockResolvedValue([]);

      await getShopsService.getAllShops(params);

      expect(getShopsRepository.getAllShops).toHaveBeenCalledWith(
        params,
        undefined,
      );
    });

    it("passes the status filter independently", async () => {
      const params = buildParams({ status: "partner" });
      getShopsRepository.getAllShops.mockResolvedValue([]);

      await getShopsService.getAllShops(params);

      expect(getShopsRepository.getAllShops).toHaveBeenCalledWith(
        params,
        undefined,
      );
    });

    it("passes the isClosed filter independently, including false", async () => {
      const params = buildParams({ isClosed: false });
      getShopsRepository.getAllShops.mockResolvedValue([]);

      await getShopsService.getAllShops(params);

      expect(getShopsRepository.getAllShops).toHaveBeenCalledWith(
        params,
        undefined,
      );
    });

    it("passes combinations of optional filters", async () => {
      const params = buildParams({
        ownerId: OTHER_USER_ID,
        status: "verified",
        isClosed: true,
      });
      getShopsRepository.getAllShops.mockResolvedValue([]);

      await getShopsService.getAllShops(params);

      expect(getShopsRepository.getAllShops).toHaveBeenCalledWith(
        params,
        undefined,
      );
    });

    it("propagates the provided transaction", async () => {
      const params = buildParams();
      getShopsRepository.getAllShops.mockResolvedValue([]);

      await getShopsService.getAllShops(params, transaction);

      expect(getShopsRepository.getAllShops).toHaveBeenCalledWith(
        params,
        transaction,
      );
    });

    it("does not provide a transaction when none is supplied", async () => {
      const params = buildParams();
      getShopsRepository.getAllShops.mockResolvedValue([]);

      await getShopsService.getAllShops(params);

      expect(getShopsRepository.getAllShops).toHaveBeenCalledWith(
        params,
        undefined,
      );
    });

    it("returns the repository result", async () => {
      const shops = [buildShop(), buildShop({ id: "shop-2" })];
      getShopsRepository.getAllShops.mockResolvedValue(shops);

      const result = await getShopsService.getAllShops(buildParams());

      expect(result).toEqual(shops);
    });

    it("returns an empty array when the repository returns no shops", async () => {
      getShopsRepository.getAllShops.mockResolvedValue([]);

      const result = await getShopsService.getAllShops(buildParams());

      expect(result).toEqual([]);
      expect(result).toHaveLength(0);
    });

    it("wraps repository database errors in ShopReadError and preserves the cause", async () => {
      const databaseError = new Error("select failed");
      getShopsRepository.getAllShops.mockRejectedValue(databaseError);

      const promise = getShopsService.getAllShops(buildParams());

      await expect(promise).rejects.toBeInstanceOf(ShopReadError);
      await expect(promise).rejects.toMatchObject({
        code: "SHOP_READ_FAILED",
        cause: databaseError,
      });
    });

    it("does not double-wrap existing application errors", async () => {
      const applicationError = new ShopNotFoundError();
      getShopsRepository.getAllShops.mockRejectedValue(applicationError);

      const promise = getShopsService.getAllShops(buildParams());

      await expect(promise).rejects.toBe(applicationError);
    });
  });

  describe("getOneShop", () => {
    it("throws ForbiddenError when the owner lacks shop.read_self", async () => {
      getUsersService.getOneUser.mockResolvedValue({} as never);
      getShopsRepository.getOneShop.mockResolvedValue(buildShop());
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = getShopsService.getOneShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      await expect(promise).rejects.toThrow(FORBIDDEN_MESSAGE);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.read_self",
      );
    });

    it("throws ForbiddenError when a non-owner lacks shop.read_one", async () => {
      getUsersService.getOneUser.mockResolvedValue({} as never);
      getShopsRepository.getOneShop.mockResolvedValue(
        buildShop({ owner_id: OTHER_USER_ID }),
      );
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = getShopsService.getOneShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      await expect(promise).rejects.toThrow(FORBIDDEN_MESSAGE);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.read_one",
      );
    });

    it("checks only shop.read_self when the user owns the shop", async () => {
      getUsersService.getOneUser.mockResolvedValue({} as never);
      getShopsRepository.getOneShop.mockResolvedValue(buildShop());
      getPermissionService.getPermission.mockResolvedValue(true);

      await getShopsService.getOneShop(USER_ID, SHOP_ID);

      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.read_self",
      );
      expect(getPermissionService.getPermission).not.toHaveBeenCalledWith(
        USER_ID,
        "shop.read_one",
      );
    });

    it("checks only shop.read_one when the user does not own the shop", async () => {
      getUsersService.getOneUser.mockResolvedValue({} as never);
      getShopsRepository.getOneShop.mockResolvedValue(
        buildShop({ owner_id: OTHER_USER_ID }),
      );
      getPermissionService.getPermission.mockResolvedValue(true);

      await getShopsService.getOneShop(USER_ID, SHOP_ID);

      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.read_one",
      );
      expect(getPermissionService.getPermission).not.toHaveBeenCalledWith(
        USER_ID,
        "shop.read_self",
      );
    });

    it("does not perform a permission check when the shop is missing", async () => {
      getUsersService.getOneUser.mockResolvedValue({} as never);
      getShopsRepository.getOneShop.mockResolvedValue(null);

      const promise = getShopsService.getOneShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(ShopNotFoundError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
    });

    it("does not perform a repository lookup when the user check fails", async () => {
      getUsersService.getOneUser.mockRejectedValue(new UserNotFoundError());

      const promise = getShopsService.getOneShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(UserNotFoundError);
      expect(getShopsRepository.getOneShop).not.toHaveBeenCalled();
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
    });

    it("passes the provided transaction to the repository and user service", async () => {
      getUsersService.getOneUser.mockResolvedValue({} as never);
      getShopsRepository.getOneShop.mockResolvedValue(buildShop());
      getPermissionService.getPermission.mockResolvedValue(true);

      await getShopsService.getOneShop(
        USER_ID,
        SHOP_ID,
        false,
        transaction,
      );

      expect(getUsersService.getOneUser).toHaveBeenCalledWith(
        USER_ID,
        USER_ID,
        false,
        true,
        transaction,
      );
      expect(getShopsRepository.getOneShop).toHaveBeenCalledWith(
        SHOP_ID,
        false,
        transaction,
      );
    });

    it("does not provide a transaction when none is supplied", async () => {
      getUsersService.getOneUser.mockResolvedValue({} as never);
      getShopsRepository.getOneShop.mockResolvedValue(buildShop());
      getPermissionService.getPermission.mockResolvedValue(true);

      await getShopsService.getOneShop(USER_ID, SHOP_ID);

      expect(getUsersService.getOneUser).toHaveBeenCalledWith(
        USER_ID,
        USER_ID,
        false,
        true,
        undefined,
      );
      expect(getShopsRepository.getOneShop).toHaveBeenCalledWith(
        SHOP_ID,
        false,
        undefined,
      );
    });

    it("verifies the requesting user through GetUsersService", async () => {
      getUsersService.getOneUser.mockResolvedValue({} as never);
      getShopsRepository.getOneShop.mockResolvedValue(buildShop());
      getPermissionService.getPermission.mockResolvedValue(true);

      await getShopsService.getOneShop(USER_ID, SHOP_ID);

      expect(getUsersService.getOneUser).toHaveBeenCalledTimes(1);
      expect(getUsersService.getOneUser).toHaveBeenCalledWith(
        USER_ID,
        USER_ID,
        false,
        true,
        undefined,
      );
    });

    it("propagates UserNotFoundError from GetUsersService", async () => {
      const userNotFoundError = new UserNotFoundError();
      getUsersService.getOneUser.mockRejectedValue(userNotFoundError);

      const promise = getShopsService.getOneShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBe(userNotFoundError);
    });

    it("throws ShopNotFoundError when the shop does not exist", async () => {
      getUsersService.getOneUser.mockResolvedValue({} as never);
      getShopsRepository.getOneShop.mockResolvedValue(null);

      const promise = getShopsService.getOneShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(ShopNotFoundError);
      await expect(promise).rejects.toMatchObject({
        code: "SHOP_NOT_FOUND",
        statusCode: 404,
      });
    });

    it("passes getDeletedShops true to the repository", async () => {
      getUsersService.getOneUser.mockResolvedValue({} as never);
      getShopsRepository.getOneShop.mockResolvedValue(buildShop());
      getPermissionService.getPermission.mockResolvedValue(true);

      await getShopsService.getOneShop(USER_ID, SHOP_ID, true);

      expect(getShopsRepository.getOneShop).toHaveBeenCalledWith(
        SHOP_ID,
        true,
        undefined,
      );
    });

    it("passes getDeletedShops false to the repository", async () => {
      getUsersService.getOneUser.mockResolvedValue({} as never);
      getShopsRepository.getOneShop.mockResolvedValue(buildShop());
      getPermissionService.getPermission.mockResolvedValue(true);

      await getShopsService.getOneShop(USER_ID, SHOP_ID, false);

      expect(getShopsRepository.getOneShop).toHaveBeenCalledWith(
        SHOP_ID,
        false,
        undefined,
      );
    });

    it("returns the shop when all checks succeed", async () => {
      const shop = buildShop();
      getUsersService.getOneUser.mockResolvedValue({} as never);
      getShopsRepository.getOneShop.mockResolvedValue(shop);
      getPermissionService.getPermission.mockResolvedValue(true);

      const result = await getShopsService.getOneShop(USER_ID, SHOP_ID);

      expect(result).toBe(shop);
    });

    it("wraps repository database errors in ShopReadError and preserves the cause", async () => {
      const databaseError = new Error("select failed");
      getUsersService.getOneUser.mockResolvedValue({} as never);
      getShopsRepository.getOneShop.mockRejectedValue(databaseError);

      const promise = getShopsService.getOneShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(ShopReadError);
      await expect(promise).rejects.toMatchObject({
        code: "SHOP_READ_FAILED",
        cause: databaseError,
      });
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
    });

    it("propagates permission-service errors without wrapping them", async () => {
      const permissionError = new Error("permission store unavailable");
      getUsersService.getOneUser.mockResolvedValue({} as never);
      getShopsRepository.getOneShop.mockResolvedValue(buildShop());
      getPermissionService.getPermission.mockRejectedValue(permissionError);

      const promise = getShopsService.getOneShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBe(permissionError);
    });
  });

  describe("getShopsByIds", () => {
    it("calls the repository with the ids and no transaction when none is supplied", async () => {
      const shops = [buildShopModel()];
      getShopsRepository.getShopsByIds.mockResolvedValue(shops);

      const result = await getShopsService.getShopsByIds([SHOP_ID]);

      expect(result).toBe(shops);
      expect(getShopsRepository.getShopsByIds).toHaveBeenCalledTimes(1);
      expect(getShopsRepository.getShopsByIds).toHaveBeenCalledWith(
        [SHOP_ID],
        undefined,
      );
    });

    it("passes the provided transaction to the repository", async () => {
      getShopsRepository.getShopsByIds.mockResolvedValue([]);

      await getShopsService.getShopsByIds([SHOP_ID], transaction);

      expect(getShopsRepository.getShopsByIds).toHaveBeenCalledWith(
        [SHOP_ID],
        transaction,
      );
    });

    it("returns an empty array without touching permissions or users", async () => {
      getShopsRepository.getShopsByIds.mockResolvedValue([]);

      const result = await getShopsService.getShopsByIds([]);

      expect(result).toEqual([]);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(getUsersService.getOneUser).not.toHaveBeenCalled();
    });

    it("returns the repository result unchanged", async () => {
      const shops = [
        buildShopModel(),
        buildShopModel({
          id: "40000000-0000-4000-8000-000000000002",
          displayName: "Other Shop",
        }),
      ];
      getShopsRepository.getShopsByIds.mockResolvedValue(shops);

      const result = await getShopsService.getShopsByIds([SHOP_ID]);

      expect(result).toEqual(shops);
    });

    it("wraps repository database errors in ShopReadError and preserves the cause", async () => {
      const databaseError = new Error("select failed");
      getShopsRepository.getShopsByIds.mockRejectedValue(databaseError);

      const promise = getShopsService.getShopsByIds([SHOP_ID]);

      await expect(promise).rejects.toBeInstanceOf(ShopReadError);
      await expect(promise).rejects.toMatchObject({
        code: "SHOP_READ_FAILED",
        cause: databaseError,
      });
    });

    it("does not double-wrap existing application errors", async () => {
      const applicationError = new ShopNotFoundError();
      getShopsRepository.getShopsByIds.mockRejectedValue(applicationError);

      const promise = getShopsService.getShopsByIds([SHOP_ID]);

      await expect(promise).rejects.toBe(applicationError);
    });
  });
});
