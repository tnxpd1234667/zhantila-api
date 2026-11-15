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
import { FollowShopsRepository } from "../../../repositories/followShops.repository";
import type { FollowShopResponse } from "../../../response-schemas/followShops.schema";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";
const FOLLOW_ID = "50000000-0000-4000-8000-000000000001";
const FOLLOWED_AT = new Date("2026-01-03T00:00:00.000Z");

function buildFollowRecord(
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

function buildResponse(
  overrides: Partial<FollowShopResponse> = {},
): FollowShopResponse {
  return {
    id: FOLLOW_ID,
    user_id: USER_ID,
    shop_id: SHOP_ID,
    followed_at: FOLLOWED_AT,
    ...overrides,
  };
}

describe("FollowShopsRepository", () => {
  let followShopsRepository: FollowShopsRepository;
  let transaction: Transaction;

  beforeEach(() => {
    followShopsRepository = new FollowShopsRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("creates a shop follow with the mapped attributes and supplied transaction", async () => {
    const createMock = jest
      .spyOn(ShopFollows, "create")
      .mockResolvedValue(buildFollowRecord() as never);

    const result = await followShopsRepository.followShop(
      { user_id: USER_ID, shop_id: SHOP_ID },
      transaction,
    );

    expect(result).toEqual(buildResponse());
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledWith(
      { userId: USER_ID, shopId: SHOP_ID },
      { transaction },
    );
  });

  it("relies on the model defaults instead of generating an id or followed_at", async () => {
    const createMock = jest
      .spyOn(ShopFollows, "create")
      .mockResolvedValue(buildFollowRecord() as never);

    await followShopsRepository.followShop(
      { user_id: USER_ID, shop_id: SHOP_ID },
      transaction,
    );

    const values = createMock.mock.calls[0][0] as Record<string, unknown>;
    expect(values).not.toHaveProperty("id");
    expect(values).not.toHaveProperty("followedAt");
  });

  it("returns the created follow record mapped to the response shape", async () => {
    jest
      .spyOn(ShopFollows, "create")
      .mockResolvedValue(buildFollowRecord() as never);

    const result = await followShopsRepository.followShop(
      { user_id: USER_ID, shop_id: SHOP_ID },
      transaction,
    );

    expect(result).toEqual({
      id: FOLLOW_ID,
      user_id: USER_ID,
      shop_id: SHOP_ID,
      followed_at: FOLLOWED_AT,
    });
  });

  it("propagates database/model errors", async () => {
    const databaseError = new Error("insert failed");
    jest
      .spyOn(ShopFollows, "create")
      .mockRejectedValue(databaseError as never);

    const promise = followShopsRepository.followShop(
      { user_id: USER_ID, shop_id: SHOP_ID },
      transaction,
    );

    await expect(promise).rejects.toBe(databaseError);
  });
});
