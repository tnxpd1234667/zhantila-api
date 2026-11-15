import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import {
  Shops,
  type ShopsAttributes,
} from "../../../../../../src/Infrastructure/postgres-sequelize/models/Shops";
import { UpdateShopsRepository } from "../../../../../../src/domains/shops/repositories/updateShops.repository";
import type { UpdateShop } from "../../../../../../src/domains/shops/request-schemas/updateShops.schema";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";

function buildPayload(overrides: Partial<UpdateShop> = {}): UpdateShop {
  return {
    display_name: "Updated Shop",
    ...overrides,
  };
}

function buildShop(
  overrides: Partial<ShopsAttributes> = {},
): Shops {
  return {
    id: SHOP_ID,
    displayName: "Updated Shop",
    description: "A test shop.",
    status: "unverified",
    isClosed: true,
    ownerId: USER_ID,
    deletedAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-02T00:00:00.000Z"),
    ...overrides,
  } as unknown as Shops;
}

describe("UpdateShopsRepository", () => {
  let updateShopsRepository: UpdateShopsRepository;
  let transaction: Transaction;

  beforeEach(() => {
    updateShopsRepository = new UpdateShopsRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("updates the shop identified by the supplied shop id", async () => {
    const updateMock = jest
      .spyOn(Shops, "update")
      .mockResolvedValue([1, [buildShop()]] as never);

    await updateShopsRepository.updateShop(
      SHOP_ID,
      buildPayload(),
      transaction,
    );

    expect(updateMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ where: { id: SHOP_ID } }),
    );
  });

  it("maps the update payload to the correct model attributes", async () => {
    const updateMock = jest
      .spyOn(Shops, "update")
      .mockResolvedValue([1, [buildShop()]] as never);

    await updateShopsRepository.updateShop(
      SHOP_ID,
      buildPayload({
        display_name: "Renamed Shop",
        description: "Updated description.",
        status: "verified",
        is_closed: false,
      }),
      transaction,
    );

    expect(updateMock).toHaveBeenCalledWith(
      {
        displayName: "Renamed Shop",
        description: "Updated description.",
        status: "verified",
        isClosed: false,
      },
      {
        where: { id: SHOP_ID },
        transaction,
        returning: true,
      },
    );
  });

  it("passes only the provided attributes to the model", async () => {
    const updateMock = jest
      .spyOn(Shops, "update")
      .mockResolvedValue([1, [buildShop()]] as never);

    await updateShopsRepository.updateShop(
      SHOP_ID,
      { status: "partner" },
      transaction,
    );

    expect(updateMock).toHaveBeenCalledWith(
      { status: "partner" },
      {
        where: { id: SHOP_ID },
        transaction,
        returning: true,
      },
    );
  });

  it("passes the supplied transaction to the model operation", async () => {
    const updateMock = jest
      .spyOn(Shops, "update")
      .mockResolvedValue([1, [buildShop()]] as never);

    await updateShopsRepository.updateShop(
      SHOP_ID,
      buildPayload(),
      transaction,
    );

    expect(updateMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ transaction }),
    );
  });

  it("returns the updated shop attributes", async () => {
    const updatedAt = new Date("2026-01-03T00:00:00.000Z");
    jest.spyOn(Shops, "update").mockResolvedValue([
      1,
      [buildShop({ updatedAt })],
    ] as never);

    const result = await updateShopsRepository.updateShop(
      SHOP_ID,
      buildPayload(),
      transaction,
    );

    expect(result).toEqual({
      id: SHOP_ID,
      display_name: "Updated Shop",
      description: "A test shop.",
      status: "unverified",
      is_closed: true,
      owner_id: USER_ID,
      created_at: new Date("2026-01-01T00:00:00.000Z"),
      updated_at: updatedAt,
    });
  });

  it("omits description when the updated shop has no description", async () => {
    jest
      .spyOn(Shops, "update")
      .mockResolvedValue([1, [buildShop({ description: null })] ] as never);

    const result = await updateShopsRepository.updateShop(
      SHOP_ID,
      buildPayload(),
      transaction,
    );

    expect(result).not.toBeNull();
    expect(result).not.toHaveProperty("description");
  });

  it("returns null when no shop row is updated", async () => {
    jest.spyOn(Shops, "update").mockResolvedValue([0, []] as never);

    const result = await updateShopsRepository.updateShop(
      SHOP_ID,
      buildPayload(),
      transaction,
    );

    expect(result).toBeNull();
  });

  it("returns null when the model returns no updated records", async () => {
    jest.spyOn(Shops, "update").mockResolvedValue([1, []] as never);

    const result = await updateShopsRepository.updateShop(
      SHOP_ID,
      buildPayload(),
      transaction,
    );

    expect(result).toBeNull();
  });

  it("propagates model/database errors", async () => {
    const databaseError = new Error("update failed");
    jest.spyOn(Shops, "update").mockRejectedValue(databaseError as never);

    const promise = updateShopsRepository.updateShop(
      SHOP_ID,
      buildPayload(),
      transaction,
    );

    await expect(promise).rejects.toBe(databaseError);
  });

  it("uses the Shops update method with returning enabled", async () => {
    const updateMock = jest
      .spyOn(Shops, "update")
      .mockResolvedValue([1, [buildShop()]] as never);
    const findOneMock = jest.spyOn(Shops, "findOne");

    await updateShopsRepository.updateShop(
      SHOP_ID,
      buildPayload(),
      transaction,
    );

    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(updateMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ returning: true }),
    );
    expect(findOneMock).not.toHaveBeenCalled();
  });
});
