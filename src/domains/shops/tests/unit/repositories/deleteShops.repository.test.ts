import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import { Shops } from "../../../../../../src/Infrastructure/postgres-sequelize/models/Shops";
import { DeleteShopsRepository } from "../../../../../../src/domains/shops/repositories/deleteShops.repository";

const SHOP_ID = "40000000-0000-4000-8000-000000000001";

describe("DeleteShopsRepository", () => {
  let deleteShopsRepository: DeleteShopsRepository;
  let transaction: Transaction;

  beforeEach(() => {
    deleteShopsRepository = new DeleteShopsRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("soft deletes the shop by updating its deleted_at column", async () => {
    const updateMock = jest
      .spyOn(Shops, "update")
      .mockResolvedValue([1] as never);

    await deleteShopsRepository.deleteShop(SHOP_ID, transaction);

    expect(updateMock).toHaveBeenCalledWith(
      { deletedAt: expect.any(Date) },
      {
        where: { id: SHOP_ID },
        transaction,
      },
    );
  });

  it("does not physically destroy the shop", async () => {
    jest.spyOn(Shops, "update").mockResolvedValue([1] as never);
    const destroyMock = jest.spyOn(Shops, "destroy");

    await deleteShopsRepository.deleteShop(SHOP_ID, transaction);

    expect(destroyMock).not.toHaveBeenCalled();
  });

  it("returns true when a shop row is updated", async () => {
    jest.spyOn(Shops, "update").mockResolvedValue([1] as never);

    const result = await deleteShopsRepository.deleteShop(
      SHOP_ID,
      transaction,
    );

    expect(result).toBe(true);
  });

  it("returns false when no shop row is updated", async () => {
    jest.spyOn(Shops, "update").mockResolvedValue([0] as never);

    const result = await deleteShopsRepository.deleteShop(
      SHOP_ID,
      transaction,
    );

    expect(result).toBe(false);
  });

  it("passes the supplied transaction to the Shops model", async () => {
    const updateMock = jest
      .spyOn(Shops, "update")
      .mockResolvedValue([1] as never);

    await deleteShopsRepository.deleteShop(SHOP_ID, transaction);

    expect(updateMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ transaction }),
    );
  });

  it("propagates model/database errors", async () => {
    const databaseError = new Error("update failed");
    jest.spyOn(Shops, "update").mockRejectedValue(databaseError as never);

    const promise = deleteShopsRepository.deleteShop(SHOP_ID, transaction);

    await expect(promise).rejects.toBe(databaseError);
  });
});
