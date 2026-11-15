import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import { UniqueConstraintError, type Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import { UnauthorizedError } from "../../../../../../domains/users/errors/user.errors";
import {
  ShopAlreadyFollowedError,
  ShopFollowCreationError,
} from "../../../errors/shopFollow.errors";
import type { FollowShopsRepository } from "../../../repositories/followShops.repository";
import type { FollowShopResponse } from "../../../response-schemas/followShops.schema";
import { FollowShopsService } from "../../../services/followShops.service";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";
const FOLLOW_ID = "50000000-0000-4000-8000-000000000001";
const FOLLOWED_AT = new Date("2026-01-03T00:00:00.000Z");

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

describe("FollowShopsService", () => {
  let followShopsService: FollowShopsService;
  let followShopsRepository: jest.Mocked<FollowShopsRepository>;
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

    followShopsRepository = {
      followShop: jest.fn(),
    } as unknown as jest.Mocked<FollowShopsRepository>;

    followShopsService = new FollowShopsService(
      followShopsRepository,
      sequelize as unknown as Sequelize,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("followShop", () => {
    it("throws UnauthorizedError when the authenticated user id is missing", async () => {
      const promise = followShopsService.followShop("", SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(UnauthorizedError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(followShopsRepository.followShop).not.toHaveBeenCalled();
    });

    it("passes the authenticated user and shop to the repository with the transaction", async () => {
      const follow = buildResponse();
      followShopsRepository.followShop.mockResolvedValue(follow);

      const result = await followShopsService.followShop(USER_ID, SHOP_ID);

      expect(result).toBe(follow);
      expect(followShopsRepository.followShop).toHaveBeenCalledTimes(1);
      expect(followShopsRepository.followShop).toHaveBeenCalledWith(
        { user_id: USER_ID, shop_id: SHOP_ID },
        transaction,
      );
    });

    it("returns the created follow record", async () => {
      const follow = buildResponse();
      followShopsRepository.followShop.mockResolvedValue(follow);

      const result = await followShopsService.followShop(USER_ID, SHOP_ID);

      expect(result).toEqual(buildResponse());
    });

    it("creates, uses, and commits an internal transaction on success", async () => {
      followShopsRepository.followShop.mockResolvedValue(buildResponse());

      await followShopsService.followShop(USER_ID, SHOP_ID);

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("rolls back an internal transaction on failure", async () => {
      followShopsRepository.followShop.mockRejectedValue(
        new Error("insert failed"),
      );

      const promise = followShopsService.followShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(ShopFollowCreationError);
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("wraps repository database errors in ShopFollowCreationError and preserves the cause", async () => {
      const databaseError = new Error("insert failed");
      followShopsRepository.followShop.mockRejectedValue(databaseError);

      const promise = followShopsService.followShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(ShopFollowCreationError);
      await expect(promise).rejects.toMatchObject({
        code: "SHOP_FOLLOW_CREATION_FAILED",
        cause: databaseError,
      });
    });

    it("translates a unique constraint violation into ShopAlreadyFollowedError", async () => {
      const uniqueError = new UniqueConstraintError({
        message: "duplicate key value violates unique constraint",
      });
      followShopsRepository.followShop.mockRejectedValue(uniqueError);

      const promise = followShopsService.followShop(USER_ID, SHOP_ID);

      await expect(promise).rejects.toBeInstanceOf(ShopAlreadyFollowedError);
      await expect(promise).rejects.toMatchObject({
        code: "SHOP_ALREADY_FOLLOWED",
        statusCode: 409,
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

      const follow = buildResponse();
      followShopsRepository.followShop.mockResolvedValue(follow);

      const result = await followShopsService.followShop(
        USER_ID,
        SHOP_ID,
        externalTransaction,
      );

      expect(result).toBe(follow);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(followShopsRepository.followShop).toHaveBeenCalledWith(
        { user_id: USER_ID, shop_id: SHOP_ID },
        externalTransaction,
      );
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("does not roll back an externally supplied transaction when creation fails", async () => {
      const externalCommit = jest.fn<() => Promise<void>>();
      const externalRollback = jest.fn<() => Promise<void>>();
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      followShopsRepository.followShop.mockRejectedValue(
        new Error("insert failed"),
      );

      const promise = followShopsService.followShop(
        USER_ID,
        SHOP_ID,
        externalTransaction,
      );

      await expect(promise).rejects.toBeInstanceOf(ShopFollowCreationError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
    });
  });
});
