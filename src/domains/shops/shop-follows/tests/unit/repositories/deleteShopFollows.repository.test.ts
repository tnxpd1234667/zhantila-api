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
import { DeleteShopFollowsRepository } from "../../../repositories/deleteShopFollows.repository";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";

describe("DeleteShopFollowsRepository", () => {
  let deleteShopFollowsRepository: DeleteShopFollowsRepository;
  let transaction: Transaction;

  beforeEach(() => {
    deleteShopFollowsRepository = new DeleteShopFollowsRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("destroys the relationship matching both user_id and shop_id with the supplied transaction", async () => {
    const destroyMock = jest
      .spyOn(ShopFollows, "destroy")
      .mockResolvedValue(1 as never);

    const result = await deleteShopFollowsRepository.removeShopFollow(
      USER_ID,
      SHOP_ID,
      transaction,
    );

    expect(result).toBe(true);
    expect(destroyMock).toHaveBeenCalledTimes(1);
    expect(destroyMock).toHaveBeenCalledWith({
      where: { userId: USER_ID, shopId: SHOP_ID },
      transaction,
    });
  });

  it("returns true when a row was deleted", async () => {
    jest.spyOn(ShopFollows, "destroy").mockResolvedValue(1 as never);

    const result = await deleteShopFollowsRepository.removeShopFollow(
      USER_ID,
      SHOP_ID,
      transaction,
    );

    expect(result).toBe(true);
  });

  it("returns false when no matching row was deleted", async () => {
    jest.spyOn(ShopFollows, "destroy").mockResolvedValue(0 as never);

    const result = await deleteShopFollowsRepository.removeShopFollow(
      USER_ID,
      SHOP_ID,
      transaction,
    );

    expect(result).toBe(false);
  });

  it("propagates database/model errors", async () => {
    const databaseError = new Error("delete failed");
    jest
      .spyOn(ShopFollows, "destroy")
      .mockRejectedValue(databaseError as never);

    const promise = deleteShopFollowsRepository.removeShopFollow(
      USER_ID,
      SHOP_ID,
      transaction,
    );

    await expect(promise).rejects.toBe(databaseError);
  });
});
