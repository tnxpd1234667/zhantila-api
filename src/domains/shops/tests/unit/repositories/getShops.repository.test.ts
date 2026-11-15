import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import { Op } from "sequelize";
import {
  Shops,
  type ShopsAttributes,
} from "../../../../../../src/Infrastructure/postgres-sequelize/models/Shops";
import { GetShopsRepository } from "../../../../../../src/domains/shops/repositories/getShops.repository";
import type {
  GetAllShopsResponse,
  GetOneShopResponse,
} from "../../../../../../src/domains/shops/response-schemas/getShops.schema";
import type { GetAllShopsParams } from "../../../../../../src/domains/shops/types/getShops.type";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const OTHER_USER_ID = "10000000-0000-4000-8000-000000000003";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";

function buildShop(
  overrides: Partial<ShopsAttributes> = {},
): Shops {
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
  } as unknown as Shops;
}

function buildResponse(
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

describe("GetShopsRepository", () => {
  let getShopsRepository: GetShopsRepository;
  let transaction: Transaction;

  beforeEach(() => {
    getShopsRepository = new GetShopsRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("getAllShops", () => {
    it("returns matching shops with no optional filters and excludes deleted shops", async () => {
      const shop = buildShop();
      const findAllMock = jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([shop] as never);

      const result = await getShopsRepository.getAllShops(buildParams());

      expect(result).toEqual([buildResponse()]);
      expect(findAllMock).toHaveBeenCalledTimes(1);
      expect(findAllMock).toHaveBeenCalledWith({
        where: { deletedAt: null },
        order: [["createdAt", "DESC"]],
        limit: 10,
        offset: 0,
        transaction: undefined,
      });
    });

    it("filters by ownerId when supplied", async () => {
      const findAllMock = jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([buildShop({ ownerId: OTHER_USER_ID })] as never);

      await getShopsRepository.getAllShops(
        buildParams({ ownerId: OTHER_USER_ID }),
      );

      expect(findAllMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deletedAt: null, ownerId: OTHER_USER_ID },
        }),
      );
    });

    it("filters by status when supplied", async () => {
      const findAllMock = jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([buildShop({ status: "verified" })] as never);

      await getShopsRepository.getAllShops(
        buildParams({ status: "verified" }),
      );

      expect(findAllMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deletedAt: null, status: "verified" },
        }),
      );
    });

    it("filters by isClosed when supplied, including false", async () => {
      const findAllMock = jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([buildShop({ isClosed: false })] as never);

      await getShopsRepository.getAllShops(
        buildParams({ isClosed: false }),
      );

      expect(findAllMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { deletedAt: null, isClosed: false },
        }),
      );
    });

    it("applies combinations of optional filters together", async () => {
      const findAllMock = jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([] as never);

      await getShopsRepository.getAllShops(
        buildParams({
          ownerId: OTHER_USER_ID,
          status: "partner",
          isClosed: true,
        }),
      );

      expect(findAllMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            deletedAt: null,
            ownerId: OTHER_USER_ID,
            status: "partner",
            isClosed: true,
          },
        }),
      );
    });

    it("always excludes soft-deleted shops", async () => {
      const findAllMock = jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([] as never);

      await getShopsRepository.getAllShops(buildParams());

      expect(findAllMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ deletedAt: null }),
        }),
      );
    });

    it("sorts by createdAt in ascending order", async () => {
      const findAllMock = jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([] as never);

      await getShopsRepository.getAllShops(buildParams({ order: "asc" }));

      expect(findAllMock).toHaveBeenCalledWith(
        expect.objectContaining({ order: [["createdAt", "ASC"]] }),
      );
    });

    it("sorts by createdAt in descending order", async () => {
      const findAllMock = jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([] as never);

      await getShopsRepository.getAllShops(buildParams({ order: "desc" }));

      expect(findAllMock).toHaveBeenCalledWith(
        expect.objectContaining({ order: [["createdAt", "DESC"]] }),
      );
    });

    it("applies pagination and limit", async () => {
      const findAllMock = jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([] as never);

      await getShopsRepository.getAllShops(
        buildParams({ page: 3, limit: 25 }),
      );

      expect(findAllMock).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 25, offset: 50 }),
      );
    });

    it("uses the provided transaction", async () => {
      const findAllMock = jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([] as never);

      await getShopsRepository.getAllShops(buildParams(), transaction);

      expect(findAllMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction }),
      );
    });

    it("does not use a transaction when none is provided", async () => {
      const findAllMock = jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([] as never);

      await getShopsRepository.getAllShops(buildParams());

      expect(findAllMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction: undefined }),
      );
    });

    it("propagates database/model errors", async () => {
      const databaseError = new Error("select failed");
      jest.spyOn(Shops, "findAll").mockRejectedValue(databaseError as never);

      const promise = getShopsRepository.getAllShops(buildParams());

      await expect(promise).rejects.toBe(databaseError);
    });

    it("uses the Shops model with the expected query arguments", async () => {
      const findAllMock = jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([buildShop()] as never);
      const findOneMock = jest.spyOn(Shops, "findOne");

      await getShopsRepository.getAllShops(buildParams());

      expect(findAllMock).toHaveBeenCalledTimes(1);
      expect(findOneMock).not.toHaveBeenCalled();
    });

    it("returns an empty array when no shops match", async () => {
      jest.spyOn(Shops, "findAll").mockResolvedValue([] as never);

      const result: GetAllShopsResponse =
        await getShopsRepository.getAllShops(buildParams());

      expect(result).toEqual([]);
    });

    it("omits description when the shop has no description", async () => {
      jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([buildShop({ description: null })] as never);

      const result = await getShopsRepository.getAllShops(buildParams());

      expect(result[0]).not.toHaveProperty("description");
    });
  });

  describe("getOneShop", () => {
    it("returns an existing active shop", async () => {
      const findOneMock = jest
        .spyOn(Shops, "findOne")
        .mockResolvedValue(buildShop() as never);

      const result = await getShopsRepository.getOneShop(SHOP_ID);

      expect(result).toEqual(buildResponse());
      expect(findOneMock).toHaveBeenCalledWith({
        where: { id: SHOP_ID, deletedAt: null },
        transaction: undefined,
      });
    });

    it("allows soft-deleted shops when getDeletedShops is true", async () => {
      const deletedAt = new Date("2026-01-03T00:00:00.000Z");
      const findOneMock = jest
        .spyOn(Shops, "findOne")
        .mockResolvedValue(buildShop({ deletedAt }) as never);

      const result = await getShopsRepository.getOneShop(
        SHOP_ID,
        true,
      );

      expect(result).toEqual(buildResponse());
      expect(findOneMock).toHaveBeenCalledWith({
        where: { id: SHOP_ID },
        transaction: undefined,
      });
    });

    it("excludes soft-deleted shops when getDeletedShops is false", async () => {
      const findOneMock = jest
        .spyOn(Shops, "findOne")
        .mockResolvedValue(null);

      const result = await getShopsRepository.getOneShop(
        SHOP_ID,
        false,
      );

      expect(result).toBeNull();
      expect(findOneMock).toHaveBeenCalledWith({
        where: { id: SHOP_ID, deletedAt: null },
        transaction: undefined,
      });
    });

    it("returns null when the shop does not exist", async () => {
      jest.spyOn(Shops, "findOne").mockResolvedValue(null);

      const result = await getShopsRepository.getOneShop(SHOP_ID);

      expect(result).toBeNull();
    });

    it("uses the provided transaction", async () => {
      const findOneMock = jest
        .spyOn(Shops, "findOne")
        .mockResolvedValue(buildShop() as never);

      await getShopsRepository.getOneShop(SHOP_ID, false, transaction);

      expect(findOneMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction }),
      );
    });

    it("does not use a transaction when none is provided", async () => {
      const findOneMock = jest
        .spyOn(Shops, "findOne")
        .mockResolvedValue(buildShop() as never);

      await getShopsRepository.getOneShop(SHOP_ID);

      expect(findOneMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction: undefined }),
      );
    });

    it("propagates database/model errors", async () => {
      const databaseError = new Error("select failed");
      jest.spyOn(Shops, "findOne").mockRejectedValue(databaseError as never);

      const promise = getShopsRepository.getOneShop(SHOP_ID);

      await expect(promise).rejects.toBe(databaseError);
    });

    it("uses the Shops model with the expected query arguments", async () => {
      const findOneMock = jest
        .spyOn(Shops, "findOne")
        .mockResolvedValue(buildShop() as never);
      const findAllMock = jest.spyOn(Shops, "findAll");

      await getShopsRepository.getOneShop(SHOP_ID);

      expect(findOneMock).toHaveBeenCalledTimes(1);
      expect(findAllMock).not.toHaveBeenCalled();
    });
  });

  describe("getShopsByIds", () => {
    it("retrieves shops whose ids are in the supplied array using Op.in", async () => {
      const findAllMock = jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([buildShop()] as never);

      const result = await getShopsRepository.getShopsByIds([SHOP_ID]);

      expect(result).toEqual([buildShop()]);
      expect(findAllMock).toHaveBeenCalledTimes(1);
      expect(findAllMock).toHaveBeenCalledWith({
        where: { id: { [Op.in]: [SHOP_ID] } },
        transaction: undefined,
      });
    });

    it("filters with all supplied ids in a single batch query", async () => {
      const otherShopId = "40000000-0000-4000-8000-000000000002";
      const findAllMock = jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([] as never);

      await getShopsRepository.getShopsByIds([SHOP_ID, otherShopId]);

      expect(findAllMock).toHaveBeenCalledTimes(1);
      expect(findAllMock).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: { [Op.in]: [SHOP_ID, otherShopId] } },
        }),
      );
    });

    it("returns an empty array without querying the database for an empty id array", async () => {
      const findAllMock = jest.spyOn(Shops, "findAll");

      const result = await getShopsRepository.getShopsByIds([]);

      expect(result).toEqual([]);
      expect(findAllMock).not.toHaveBeenCalled();
    });

    it("uses the provided transaction", async () => {
      const findAllMock = jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([] as never);

      await getShopsRepository.getShopsByIds([SHOP_ID], transaction);

      expect(findAllMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction }),
      );
    });

    it("does not use a transaction when none is provided", async () => {
      const findAllMock = jest
        .spyOn(Shops, "findAll")
        .mockResolvedValue([] as never);

      await getShopsRepository.getShopsByIds([SHOP_ID]);

      expect(findAllMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction: undefined }),
      );
    });

    it("propagates database/model errors", async () => {
      const databaseError = new Error("select failed");
      jest.spyOn(Shops, "findAll").mockRejectedValue(databaseError as never);

      const promise = getShopsRepository.getShopsByIds([SHOP_ID]);

      await expect(promise).rejects.toBe(databaseError);
    });
  });
});
