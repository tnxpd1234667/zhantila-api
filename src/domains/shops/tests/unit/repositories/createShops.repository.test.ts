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
import { CreateShopsRepository } from "../../../../../../src/domains/shops/repositories/createShops.repository";
import type { CreateShop } from "../../../../../../src/domains/shops/request-schemas/createShop.schema";
import type { CreateShopResult } from "../../../../../../src/domains/shops/types/createShop.type";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";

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

describe("CreateShopsRepository", () => {
  let createShopsRepository: CreateShopsRepository;
  let transaction: Transaction;

  beforeEach(() => {
    createShopsRepository = new CreateShopsRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("creates a shop with the mapped model attributes and supplied transaction", async () => {
    const payload = buildPayload({ is_closed: false });
    const shop = buildShop({ isClosed: false });
    const createMock = jest
      .spyOn(Shops, "create")
      .mockResolvedValue(shop as never);

    const result = await createShopsRepository.createShop(
      payload,
      transaction,
    );

    expect(result).toBe(shop);
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledWith(
      {
        displayName: "Zhantila Test Shop",
        description: "A test shop.",
        status: "unverified",
        isClosed: false,
        ownerId: USER_ID,
      },
      { transaction },
    );
  });

  it("maps a missing description to null", async () => {
    const payload = buildPayload({ description: undefined });
    const createMock = jest
      .spyOn(Shops, "create")
      .mockResolvedValue(buildShop({ description: null }) as never);

    await createShopsRepository.createShop(payload, transaction);

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ description: null }),
      { transaction },
    );
  });

  it("propagates database errors from the model operation", async () => {
    const databaseError = new Error("insert failed");
    jest.spyOn(Shops, "create").mockRejectedValue(databaseError as never);

    const promise = createShopsRepository.createShop(
      buildPayload(),
      transaction,
    );

    await expect(promise).rejects.toBe(databaseError);
  });
});
