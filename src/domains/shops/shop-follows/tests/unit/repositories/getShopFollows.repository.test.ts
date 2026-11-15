import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import { ShopFollows } from "../../../../../../Infrastructure/postgres-sequelize/models/ShopFollows";
import { GetShopFollowsRepository } from "../../../repositories/getShopFollows.repository";
import type {
  GetShopFollowersParams,
  GetUserFollowingRepositoryParams,
} from "../../../types/getShopFollows.type";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const OTHER_USER_ID = "10000000-0000-4000-8000-000000000003";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";
const OTHER_SHOP_ID = "40000000-0000-4000-8000-000000000002";
const FOLLOW_ID = "50000000-0000-4000-8000-000000000001";
const FOLLOWED_AT = new Date("2026-01-03T00:00:00.000Z");

function buildFollow(
  overrides: Partial<{
    id: string;
    userId: string;
    shopId: string;
    followedAt: Date;
  }> = {},
): ShopFollows {
  return {
    id: FOLLOW_ID,
    userId: USER_ID,
    shopId: SHOP_ID,
    followedAt: FOLLOWED_AT,
    ...overrides,
  } as unknown as ShopFollows;
}

function buildFollowerParams(
  overrides: Partial<GetShopFollowersParams> = {},
): GetShopFollowersParams {
  return {
    limit: 10,
    page: 1,
    order: "desc",
    shopId: SHOP_ID,
    ...overrides,
  };
}

function buildFollowingParams(
  overrides: Partial<GetUserFollowingRepositoryParams> = {},
): GetUserFollowingRepositoryParams {
  return {
    limit: 10,
    page: 1,
    order: "desc",
    userId: USER_ID,
    ...overrides,
  };
}

describe("GetShopFollowsRepository", () => {
  let getShopFollowsRepository: GetShopFollowsRepository;
  let transaction: Transaction;

  beforeEach(() => {
    getShopFollowsRepository = new GetShopFollowsRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("getShopFollowers", () => {
    it("filters by shopId and returns intermediate records with user_id", async () => {
      const findAndCountMock = jest
        .spyOn(ShopFollows, "findAndCountAll")
        .mockResolvedValue({ rows: [buildFollow()], count: 1 } as never);

      const result = await getShopFollowsRepository.getShopFollowers(
        buildFollowerParams(),
      );

      expect(result).toEqual({
        data: [
          { id: FOLLOW_ID, user_id: USER_ID, followed_at: FOLLOWED_AT },
        ],
        meta: { page: 1, limit: 10, total: 1 },
      });
      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { shopId: SHOP_ID },
          order: [["followedAt", "DESC"]],
          limit: 10,
          offset: 0,
          transaction: undefined,
        }),
      );
    });

    it("does not include the Users or Shops associations", async () => {
      const findAndCountMock = jest
        .spyOn(ShopFollows, "findAndCountAll")
        .mockResolvedValue({ rows: [], count: 0 } as never);

      await getShopFollowsRepository.getShopFollowers(buildFollowerParams());

      const callArgs = findAndCountMock.mock.calls[0][0] as Record<
        string,
        unknown
      >;
      expect(callArgs).not.toHaveProperty("include");
    });

    it("sorts by followedAt ascending when order is asc", async () => {
      const findAndCountMock = jest
        .spyOn(ShopFollows, "findAndCountAll")
        .mockResolvedValue({ rows: [], count: 0 } as never);

      await getShopFollowsRepository.getShopFollowers(
        buildFollowerParams({ order: "asc" }),
      );

      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({ order: [["followedAt", "ASC"]] }),
      );
    });

    it("sorts by followedAt descending when order is desc", async () => {
      const findAndCountMock = jest
        .spyOn(ShopFollows, "findAndCountAll")
        .mockResolvedValue({ rows: [], count: 0 } as never);

      await getShopFollowsRepository.getShopFollowers(
        buildFollowerParams({ order: "desc" }),
      );

      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({ order: [["followedAt", "DESC"]] }),
      );
    });

    it("applies pagination and returns the pagination metadata", async () => {
      const findAndCountMock = jest
        .spyOn(ShopFollows, "findAndCountAll")
        .mockResolvedValue({ rows: [], count: 42 } as never);

      const result = await getShopFollowsRepository.getShopFollowers(
        buildFollowerParams({ page: 3, limit: 25 }),
      );

      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 25, offset: 50 }),
      );
      expect(result.meta).toEqual({ page: 3, limit: 25, total: 42 });
    });

    it("uses the provided transaction", async () => {
      const findAndCountMock = jest
        .spyOn(ShopFollows, "findAndCountAll")
        .mockResolvedValue({ rows: [], count: 0 } as never);

      await getShopFollowsRepository.getShopFollowers(
        buildFollowerParams(),
        transaction,
      );

      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction }),
      );
    });

    it("does not use a transaction when none is provided", async () => {
      const findAndCountMock = jest
        .spyOn(ShopFollows, "findAndCountAll")
        .mockResolvedValue({ rows: [], count: 0 } as never);

      await getShopFollowsRepository.getShopFollowers(buildFollowerParams());

      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction: undefined }),
      );
    });

    it("propagates database/model errors", async () => {
      const databaseError = new Error("select failed");
      jest
        .spyOn(ShopFollows, "findAndCountAll")
        .mockRejectedValue(databaseError as never);

      const promise = getShopFollowsRepository.getShopFollowers(
        buildFollowerParams(),
      );

      await expect(promise).rejects.toBe(databaseError);
    });
  });

  describe("getUserFollowing", () => {
    it("filters by userId and returns intermediate records with shop_id", async () => {
      const findAndCountMock = jest
        .spyOn(ShopFollows, "findAndCountAll")
        .mockResolvedValue({
          rows: [buildFollow({ shopId: OTHER_SHOP_ID })],
          count: 1,
        } as never);

      const result = await getShopFollowsRepository.getUserFollowing(
        buildFollowingParams(),
      );

      expect(result).toEqual({
        data: [
          { id: FOLLOW_ID, shop_id: OTHER_SHOP_ID, followed_at: FOLLOWED_AT },
        ],
        meta: { page: 1, limit: 10, total: 1 },
      });
      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { userId: USER_ID },
          order: [["followedAt", "DESC"]],
          limit: 10,
          offset: 0,
          transaction: undefined,
        }),
      );
    });

    it("does not include the Users or Shops associations", async () => {
      const findAndCountMock = jest
        .spyOn(ShopFollows, "findAndCountAll")
        .mockResolvedValue({ rows: [], count: 0 } as never);

      await getShopFollowsRepository.getUserFollowing(buildFollowingParams());

      const callArgs = findAndCountMock.mock.calls[0][0] as Record<
        string,
        unknown
      >;
      expect(callArgs).not.toHaveProperty("include");
    });

    it("sorts by followedAt ascending when order is asc", async () => {
      const findAndCountMock = jest
        .spyOn(ShopFollows, "findAndCountAll")
        .mockResolvedValue({ rows: [], count: 0 } as never);

      await getShopFollowsRepository.getUserFollowing(
        buildFollowingParams({ order: "asc" }),
      );

      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({ order: [["followedAt", "ASC"]] }),
      );
    });

    it("sorts by followedAt descending when order is desc", async () => {
      const findAndCountMock = jest
        .spyOn(ShopFollows, "findAndCountAll")
        .mockResolvedValue({ rows: [], count: 0 } as never);

      await getShopFollowsRepository.getUserFollowing(
        buildFollowingParams({ order: "desc" }),
      );

      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({ order: [["followedAt", "DESC"]] }),
      );
    });

    it("applies pagination and returns the pagination metadata", async () => {
      const findAndCountMock = jest
        .spyOn(ShopFollows, "findAndCountAll")
        .mockResolvedValue({ rows: [], count: 5 } as never);

      const result = await getShopFollowsRepository.getUserFollowing(
        buildFollowingParams({ page: 2, limit: 20 }),
      );

      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 20, offset: 20 }),
      );
      expect(result.meta).toEqual({ page: 2, limit: 20, total: 5 });
    });

    it("uses the provided transaction", async () => {
      const findAndCountMock = jest
        .spyOn(ShopFollows, "findAndCountAll")
        .mockResolvedValue({ rows: [], count: 0 } as never);

      await getShopFollowsRepository.getUserFollowing(
        buildFollowingParams(),
        transaction,
      );

      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction }),
      );
    });

    it("does not use a transaction when none is provided", async () => {
      const findAndCountMock = jest
        .spyOn(ShopFollows, "findAndCountAll")
        .mockResolvedValue({ rows: [], count: 0 } as never);

      await getShopFollowsRepository.getUserFollowing(buildFollowingParams());

      expect(findAndCountMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction: undefined }),
      );
    });

    it("propagates database/model errors", async () => {
      const databaseError = new Error("select failed");
      jest
        .spyOn(ShopFollows, "findAndCountAll")
        .mockRejectedValue(databaseError as never);

      const promise = getShopFollowsRepository.getUserFollowing(
        buildFollowingParams(),
      );

      await expect(promise).rejects.toBe(databaseError);
    });
  });

  describe("isUserFollowing", () => {
    it("queries by both userId and shopId and returns true when the follow exists", async () => {
      const findOneMock = jest
        .spyOn(ShopFollows, "findOne")
        .mockResolvedValue(buildFollow() as never);

      const result = await getShopFollowsRepository.isUserFollowing({
        userId: USER_ID,
        shopId: SHOP_ID,
      });

      expect(result).toBe(true);
      expect(findOneMock).toHaveBeenCalledWith({
        where: { userId: USER_ID, shopId: SHOP_ID },
        attributes: ["id"],
        transaction: undefined,
      });
    });

    it("returns false when the relationship does not exist", async () => {
      jest.spyOn(ShopFollows, "findOne").mockResolvedValue(null);

      const result = await getShopFollowsRepository.isUserFollowing({
        userId: OTHER_USER_ID,
        shopId: SHOP_ID,
      });

      expect(result).toBe(false);
    });

    it("uses the provided transaction", async () => {
      const findOneMock = jest
        .spyOn(ShopFollows, "findOne")
        .mockResolvedValue(null);

      await getShopFollowsRepository.isUserFollowing(
        { userId: USER_ID, shopId: SHOP_ID },
        transaction,
      );

      expect(findOneMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction }),
      );
    });

    it("propagates database/model errors", async () => {
      const databaseError = new Error("select failed");
      jest
        .spyOn(ShopFollows, "findOne")
        .mockRejectedValue(databaseError as never);

      const promise = getShopFollowsRepository.isUserFollowing({
        userId: USER_ID,
        shopId: SHOP_ID,
      });

      await expect(promise).rejects.toBe(databaseError);
    });
  });
});
