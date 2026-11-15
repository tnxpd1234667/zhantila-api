import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import { GetPermissionService } from "../../../../../../cross-cutting/authorization/service/getPermission.service";
import { ForbiddenError } from "../../../../../../domains/users/errors/user.errors";
import type { GetUsersService } from "../../../../../../domains/users/services/getUsers.service";
import type { Shops } from "../../../../../../Infrastructure/postgres-sequelize/models/Shops";
import { ShopNotFoundError } from "../../../../errors/shop.errors";
import type { GetOneShopResponse } from "../../../../response-schemas/getShops.schema";
import type { GetShopsService } from "../../../../services/getShops.service";
import { ShopFollowReadError } from "../../../errors/shopFollow.errors";
import type { GetShopFollowsRepository } from "../../../repositories/getShopFollows.repository";
import type { PublicUserProfile } from "../../../../../../domains/users/types/PublicUserProfile";
import { GetShopFollowingsService } from "../../../services/getShopFollowings.service";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const OTHER_USER_ID = "10000000-0000-4000-8000-000000000003";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";
const OTHER_SHOP_ID = "40000000-0000-4000-8000-000000000002";
const FOLLOW_ID = "50000000-0000-4000-8000-000000000001";
const FOLLOWED_AT = new Date("2026-01-03T00:00:00.000Z");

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

function buildShopModel(
  overrides: Partial<{ id: string; displayName: string }> = {},
): Shops {
  return {
    id: SHOP_ID,
    displayName: "Zhantila Test Shop",
    ...overrides,
  } as unknown as Shops;
}

function buildProfile(
  overrides: Partial<PublicUserProfile> = {},
): PublicUserProfile {
  return {
    id: USER_ID,
    display_name: "John Doe",
    ...overrides,
  };
}

describe("GetShopFollowingsService", () => {
  let getShopFollowingsService: GetShopFollowingsService;
  let getShopsService: jest.Mocked<GetShopsService>;
  let getUsersService: jest.Mocked<GetUsersService>;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let getShopFollowsRepository: jest.Mocked<GetShopFollowsRepository>;
  let transaction: Transaction;

  beforeEach(() => {
    transaction = { id: "transaction" } as unknown as Transaction;

    getShopsService = {
      getOneShop: jest.fn(),
      getAllShops: jest.fn(),
      getShopsByIds: jest.fn(),
    } as unknown as jest.Mocked<GetShopsService>;

    getUsersService = {
      getOneUser: jest.fn(),
      getAllUsers: jest.fn(),
      getPublicProfilesByIds: jest.fn(),
    } as unknown as jest.Mocked<GetUsersService>;

    getPermissionService = {
      getPermission: jest.fn(),
      checkRoleHierarchy: jest.fn(),
    } as unknown as jest.Mocked<GetPermissionService>;

    getShopFollowsRepository = {
      getShopFollowers: jest.fn(),
      getUserFollowing: jest.fn(),
      isUserFollowing: jest.fn(),
    } as unknown as jest.Mocked<GetShopFollowsRepository>;

    getShopFollowingsService = new GetShopFollowingsService(
      getShopsService,
      getUsersService,
      getPermissionService,
      getShopFollowsRepository,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("getShopFollowers", () => {
    const params = {
      limit: 10,
      page: 1,
      order: "desc" as const,
      shopId: SHOP_ID,
    };

    beforeEach(() => {
      getShopsService.getOneShop.mockResolvedValue(buildShop());
      getPermissionService.getPermission.mockResolvedValue(true);
      getShopFollowsRepository.getShopFollowers.mockResolvedValue({
        data: [
          { id: FOLLOW_ID, user_id: USER_ID, followed_at: FOLLOWED_AT },
        ],
        meta: { page: 1, limit: 10, total: 1 },
      });
      getUsersService.getPublicProfilesByIds.mockResolvedValue([
        buildProfile(),
      ]);
    });

    it("retrieves and verifies the shop through GetShopsService", async () => {
      await getShopFollowingsService.getShopFollowers(USER_ID, params);

      expect(getShopsService.getOneShop).toHaveBeenCalledTimes(1);
      expect(getShopsService.getOneShop).toHaveBeenCalledWith(
        USER_ID,
        SHOP_ID,
        false,
        undefined,
      );
    });

    it("checks shop.read_self through GetPermissionService", async () => {
      await getShopFollowingsService.getShopFollowers(USER_ID, params);

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "shop.read_self",
      );
    });

    it("throws ForbiddenError when the user does not own the shop", async () => {
      getShopsService.getOneShop.mockResolvedValue(
        buildShop({ owner_id: OTHER_USER_ID }),
      );

      const promise = getShopFollowingsService.getShopFollowers(
        USER_ID,
        params,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(getShopFollowsRepository.getShopFollowers).not.toHaveBeenCalled();
    });

    it("throws ForbiddenError when the shop.read_self permission is denied", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = getShopFollowingsService.getShopFollowers(
        USER_ID,
        params,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(getShopFollowsRepository.getShopFollowers).not.toHaveBeenCalled();
    });

    it("propagates ShopNotFoundError from the shops service", async () => {
      const notFoundError = new ShopNotFoundError();
      getShopsService.getOneShop.mockRejectedValue(notFoundError);

      const promise = getShopFollowingsService.getShopFollowers(
        USER_ID,
        params,
      );

      await expect(promise).rejects.toBe(notFoundError);
      expect(getShopFollowsRepository.getShopFollowers).not.toHaveBeenCalled();
    });

    it("calls the followers repository with the payload and transaction", async () => {
      await getShopFollowingsService.getShopFollowers(
        USER_ID,
        params,
        transaction,
      );

      expect(getShopFollowsRepository.getShopFollowers).toHaveBeenCalledWith(
        params,
        transaction,
      );
    });

    it("extracts user ids and makes exactly one batch profile call", async () => {
      getShopFollowsRepository.getShopFollowers.mockResolvedValue({
        data: [
          { id: FOLLOW_ID, user_id: USER_ID, followed_at: FOLLOWED_AT },
          {
            id: "50000000-0000-4000-8000-000000000002",
            user_id: OTHER_USER_ID,
            followed_at: FOLLOWED_AT,
          },
        ],
        meta: { page: 1, limit: 10, total: 2 },
      });
      getUsersService.getPublicProfilesByIds.mockResolvedValue([
        buildProfile(),
        buildProfile({ id: OTHER_USER_ID, display_name: "Jane Doe" }),
      ]);

      await getShopFollowingsService.getShopFollowers(USER_ID, params);

      expect(getUsersService.getPublicProfilesByIds).toHaveBeenCalledTimes(1);
      expect(getUsersService.getPublicProfilesByIds).toHaveBeenCalledWith(
        [USER_ID, OTHER_USER_ID],
        undefined,
      );
    });

    it("enriches each follower with the matching public profile by id", async () => {
      getShopFollowsRepository.getShopFollowers.mockResolvedValue({
        data: [
          { id: FOLLOW_ID, user_id: USER_ID, followed_at: FOLLOWED_AT },
          {
            id: "50000000-0000-4000-8000-000000000002",
            user_id: OTHER_USER_ID,
            followed_at: FOLLOWED_AT,
          },
        ],
        meta: { page: 1, limit: 10, total: 2 },
      });
      getUsersService.getPublicProfilesByIds.mockResolvedValue([
        buildProfile({ id: OTHER_USER_ID, display_name: "Jane Doe" }),
        buildProfile({ id: USER_ID, display_name: "John Doe" }),
      ]);

      const result = await getShopFollowingsService.getShopFollowers(
        USER_ID,
        params,
      );

      expect(result.data).toEqual([
        {
          id: FOLLOW_ID,
          user: { id: USER_ID, display_name: "John Doe" },
          followed_at: FOLLOWED_AT,
        },
        {
          id: "50000000-0000-4000-8000-000000000002",
          user: { id: OTHER_USER_ID, display_name: "Jane Doe" },
          followed_at: FOLLOWED_AT,
        },
      ]);
    });

    it("preserves pagination metadata", async () => {
      getShopFollowsRepository.getShopFollowers.mockResolvedValue({
        data: [
          { id: FOLLOW_ID, user_id: USER_ID, followed_at: FOLLOWED_AT },
        ],
        meta: { page: 4, limit: 7, total: 99 },
      });

      const result = await getShopFollowingsService.getShopFollowers(
        USER_ID,
        params,
      );

      expect(result.meta).toEqual({ page: 4, limit: 7, total: 99 });
    });

    it("does not call the users service when there are no followers", async () => {
      getShopFollowsRepository.getShopFollowers.mockResolvedValue({
        data: [],
        meta: { page: 1, limit: 10, total: 0 },
      });

      const result = await getShopFollowingsService.getShopFollowers(
        USER_ID,
        params,
      );

      expect(result.data).toEqual([]);
      expect(getUsersService.getPublicProfilesByIds).not.toHaveBeenCalled();
    });

    it("wraps repository database errors in ShopFollowReadError and preserves the cause", async () => {
      const databaseError = new Error("select failed");
      getShopFollowsRepository.getShopFollowers.mockRejectedValue(
        databaseError,
      );

      const promise = getShopFollowingsService.getShopFollowers(
        USER_ID,
        params,
      );

      await expect(promise).rejects.toBeInstanceOf(ShopFollowReadError);
      await expect(promise).rejects.toMatchObject({
        code: "SHOP_FOLLOW_READ_FAILED",
        cause: databaseError,
      });
    });
  });

  describe("getUserFollowing", () => {
    const params = { limit: 10, page: 1, order: "desc" as const };

    beforeEach(() => {
      getShopFollowsRepository.getUserFollowing.mockResolvedValue({
        data: [
          { id: FOLLOW_ID, shop_id: SHOP_ID, followed_at: FOLLOWED_AT },
        ],
        meta: { page: 1, limit: 10, total: 1 },
      });
      getShopsService.getShopsByIds.mockResolvedValue([buildShopModel()]);
    });

    it("calls getUserFollowing with the authenticated user id", async () => {
      await getShopFollowingsService.getUserFollowing(USER_ID, params);

      expect(getShopFollowsRepository.getUserFollowing).toHaveBeenCalledWith(
        { ...params, userId: USER_ID },
        undefined,
      );
      expect(getShopFollowsRepository.getShopFollowers).not.toHaveBeenCalled();
    });

    it("extracts shop ids and makes exactly one batch shop call", async () => {
      getShopFollowsRepository.getUserFollowing.mockResolvedValue({
        data: [
          { id: FOLLOW_ID, shop_id: SHOP_ID, followed_at: FOLLOWED_AT },
          {
            id: "50000000-0000-4000-8000-000000000002",
            shop_id: OTHER_SHOP_ID,
            followed_at: FOLLOWED_AT,
          },
        ],
        meta: { page: 1, limit: 10, total: 2 },
      });
      getShopsService.getShopsByIds.mockResolvedValue([
        buildShopModel(),
        buildShopModel({ id: OTHER_SHOP_ID, displayName: "Other Shop" }),
      ]);

      await getShopFollowingsService.getUserFollowing(USER_ID, params);

      expect(getShopsService.getShopsByIds).toHaveBeenCalledTimes(1);
      expect(getShopsService.getShopsByIds).toHaveBeenCalledWith(
        [SHOP_ID, OTHER_SHOP_ID],
        undefined,
      );
    });

    it("enriches each follow with the matching shop by id", async () => {
      getShopFollowsRepository.getUserFollowing.mockResolvedValue({
        data: [
          { id: FOLLOW_ID, shop_id: SHOP_ID, followed_at: FOLLOWED_AT },
        ],
        meta: { page: 1, limit: 10, total: 1 },
      });
      getShopsService.getShopsByIds.mockResolvedValue([
        buildShopModel({ displayName: "Mapped Shop" }),
      ]);

      const result = await getShopFollowingsService.getUserFollowing(
        USER_ID,
        params,
      );

      expect(result.data).toEqual([
        {
          id: FOLLOW_ID,
          shop: { id: SHOP_ID, display_name: "Mapped Shop" },
          followed_at: FOLLOWED_AT,
        },
      ]);
    });

    it("preserves pagination metadata", async () => {
      getShopFollowsRepository.getUserFollowing.mockResolvedValue({
        data: [
          { id: FOLLOW_ID, shop_id: SHOP_ID, followed_at: FOLLOWED_AT },
        ],
        meta: { page: 2, limit: 5, total: 12 },
      });

      const result = await getShopFollowingsService.getUserFollowing(
        USER_ID,
        params,
      );

      expect(result.meta).toEqual({ page: 2, limit: 5, total: 12 });
    });

    it("does not call the shops service when the user follows nothing", async () => {
      getShopFollowsRepository.getUserFollowing.mockResolvedValue({
        data: [],
        meta: { page: 1, limit: 10, total: 0 },
      });

      const result = await getShopFollowingsService.getUserFollowing(
        USER_ID,
        params,
      );

      expect(result.data).toEqual([]);
      expect(getShopsService.getShopsByIds).not.toHaveBeenCalled();
    });

    it("propagates the transaction to both the repository and the shops service", async () => {
      await getShopFollowingsService.getUserFollowing(
        USER_ID,
        params,
        transaction,
      );

      expect(getShopFollowsRepository.getUserFollowing).toHaveBeenCalledWith(
        { ...params, userId: USER_ID },
        transaction,
      );
      expect(getShopsService.getShopsByIds).toHaveBeenCalledWith(
        [SHOP_ID],
        transaction,
      );
    });

    it("wraps repository database errors in ShopFollowReadError and preserves the cause", async () => {
      const databaseError = new Error("select failed");
      getShopFollowsRepository.getUserFollowing.mockRejectedValue(
        databaseError,
      );

      const promise = getShopFollowingsService.getUserFollowing(
        USER_ID,
        params,
      );

      await expect(promise).rejects.toBeInstanceOf(ShopFollowReadError);
      await expect(promise).rejects.toMatchObject({
        code: "SHOP_FOLLOW_READ_FAILED",
        cause: databaseError,
      });
      expect(getShopsService.getShopsByIds).not.toHaveBeenCalled();
    });
  });

  describe("isUserFollowing", () => {
    it("calls the repository with both ids and returns the boolean", async () => {
      getShopFollowsRepository.isUserFollowing.mockResolvedValue(true);

      const result = await getShopFollowingsService.isUserFollowing(
        USER_ID,
        SHOP_ID,
      );

      expect(result).toBe(true);
      expect(getShopFollowsRepository.isUserFollowing).toHaveBeenCalledWith(
        { userId: USER_ID, shopId: SHOP_ID },
        undefined,
      );
    });

    it("returns false when the relationship does not exist", async () => {
      getShopFollowsRepository.isUserFollowing.mockResolvedValue(false);

      const result = await getShopFollowingsService.isUserFollowing(
        USER_ID,
        SHOP_ID,
      );

      expect(result).toBe(false);
    });

    it("propagates the transaction", async () => {
      getShopFollowsRepository.isUserFollowing.mockResolvedValue(true);

      await getShopFollowingsService.isUserFollowing(
        USER_ID,
        SHOP_ID,
        transaction,
      );

      expect(getShopFollowsRepository.isUserFollowing).toHaveBeenCalledWith(
        { userId: USER_ID, shopId: SHOP_ID },
        transaction,
      );
    });

    it("wraps repository database errors in ShopFollowReadError and preserves the cause", async () => {
      const databaseError = new Error("select failed");
      getShopFollowsRepository.isUserFollowing.mockRejectedValue(databaseError);

      const promise = getShopFollowingsService.isUserFollowing(
        USER_ID,
        SHOP_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(ShopFollowReadError);
      await expect(promise).rejects.toMatchObject({
        code: "SHOP_FOLLOW_READ_FAILED",
        cause: databaseError,
      });
    });
  });
});
