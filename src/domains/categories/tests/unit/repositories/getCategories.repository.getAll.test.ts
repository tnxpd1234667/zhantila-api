import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import { Categories } from "../../../../../../src/Infrastructure/postgres-sequelize/models/Categories";
import { GetCategoriesRepository } from "../../../../../../src/domains/categories/repositories/getCategories.repository";

const SHOP_ID = "40000000-0000-4000-8000-000000000001";
const OTHER_SHOP_ID = "40000000-0000-4000-8000-000000000002";
const CREATED_AT = new Date("2026-01-01T00:00:00.000Z");
const UPDATED_AT = new Date("2026-01-02T00:00:00.000Z");

function buildModel(overrides: Record<string, unknown> = {}) {
  return {
    id: "30000000-0000-4000-8000-000000000001",
    name: "Electronics",
    isPublic: true,
    shopId: null,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    shop: null,
    ...overrides,
  } as unknown as Categories;
}

function baseParams(overrides: Record<string, unknown> = {}) {
  return {
    page: 1,
    limit: 10,
    sort: "created_at" as const,
    order: "desc" as const,
    isPublic: true,
    shopId: null as string | null,
    ...overrides,
  };
}

describe("GetCategoriesRepository.getAllCategories", () => {
  let repository: GetCategoriesRepository;
  let transaction: Transaction;

  beforeEach(() => {
    repository = new GetCategoriesRepository();
    transaction = { id: "tx" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("DB01: retrieves public independent categories", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [buildModel({ isPublic: true, shopId: null })], count: 1 } as never);

    const result = await repository.getAllCategories(baseParams({ isPublic: true, shopId: null }));

    expect(findAndCountMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ isPublic: true, shopId: null, deletedAt: null }),
      }),
    );
    expect(result.data).toHaveLength(1);
    expect(result.meta).toEqual({ page: 1, limit: 10, total: 1 });
  });

  it("DB02: excludes private categories (query filters by isPublic)", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [], count: 0 } as never);

    await repository.getAllCategories(baseParams({ isPublic: true, shopId: null }));

    expect(findAndCountMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ isPublic: true }) }),
    );
  });

  it("DB03: excludes shop-associated public categories (query filters shopId null)", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [], count: 0 } as never);

    await repository.getAllCategories(baseParams({ isPublic: true, shopId: null }));

    expect(findAndCountMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ shopId: null }) }),
    );
  });

  it("DB04: excludes soft-deleted categories", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [], count: 0 } as never);

    await repository.getAllCategories(baseParams({ isPublic: true, shopId: null }));

    expect(findAndCountMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ deletedAt: null }) }),
    );
  });

  it("DB05: returns an empty array when no matching records exist", async () => {
    jest.spyOn(Categories, "findAndCountAll").mockResolvedValue({ rows: [], count: 0 } as never);

    const result = await repository.getAllCategories(baseParams({ isPublic: true, shopId: null }));

    expect(result).toEqual({ data: [], meta: { page: 1, limit: 10, total: 0 } });
  });

  it("DB06: retrieves private independent categories", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [buildModel({ isPublic: false, shopId: null })], count: 1 } as never);

    const result = await repository.getAllCategories(baseParams({ isPublic: false, shopId: null }));

    expect(findAndCountMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ isPublic: false, shopId: null, deletedAt: null }) }),
    );
    expect(result.data[0].isPublic).toBe(false);
  });

  it("DB07: excludes public categories (private query filters isPublic false)", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [], count: 0 } as never);

    await repository.getAllCategories(baseParams({ isPublic: false, shopId: null }));

    expect(findAndCountMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ isPublic: false }) }),
    );
  });

  it("DB08: excludes shop-associated private categories (filters shopId null)", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [], count: 0 } as never);

    await repository.getAllCategories(baseParams({ isPublic: false, shopId: null }));

    expect(findAndCountMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ shopId: null }) }),
    );
  });

  it("DB09: excludes soft-deleted private categories", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [], count: 0 } as never);

    await repository.getAllCategories(baseParams({ isPublic: false, shopId: null }));

    expect(findAndCountMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ deletedAt: null }) }),
    );
  });

  it("DB10: returns an empty array when no matching private records exist", async () => {
    jest.spyOn(Categories, "findAndCountAll").mockResolvedValue({ rows: [], count: 0 } as never);

    const result = await repository.getAllCategories(baseParams({ isPublic: false, shopId: null }));

    expect(result.data).toEqual([]);
    expect(result.meta.total).toBe(0);
  });

  it("DB11: retrieves categories using a valid shop_id", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [buildModel({ shopId: SHOP_ID, isPublic: false })], count: 1 } as never);

    const result = await repository.getAllCategories(baseParams({ isPublic: false, shopId: SHOP_ID }));

    expect(findAndCountMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ shopId: SHOP_ID }) }),
    );
    expect(result.data[0].shopId).toBe(SHOP_ID);
  });

  it("DB12: excludes categories belonging to other shops (filters by shopId)", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [], count: 0 } as never);

    await repository.getAllCategories(baseParams({ isPublic: false, shopId: SHOP_ID }));

    const where = (findAndCountMock.mock.calls[0][0] as any).where;
    expect(where.shopId).toBe(SHOP_ID);
    expect(where.shopId).not.toBe(OTHER_SHOP_ID);
  });

  it("DB13: excludes independent categories when querying by shop (filters shopId)", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [], count: 0 } as never);

    await repository.getAllCategories(baseParams({ isPublic: false, shopId: SHOP_ID }));

    expect(findAndCountMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ shopId: SHOP_ID }) }),
    );
  });

  it("DB14: excludes soft-deleted shop categories", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [], count: 0 } as never);

    await repository.getAllCategories(baseParams({ isPublic: false, shopId: SHOP_ID }));

    expect(findAndCountMock).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ deletedAt: null }) }),
    );
  });

  it("DB15: returns an empty array when the shop has no categories", async () => {
    jest.spyOn(Categories, "findAndCountAll").mockResolvedValue({ rows: [], count: 0 } as never);

    const result = await repository.getAllCategories(baseParams({ isPublic: false, shopId: SHOP_ID }));

    expect(result.data).toEqual([]);
  });

  it("DB16: returns an empty array when no categories match the supplied shop ID", async () => {
    jest.spyOn(Categories, "findAndCountAll").mockResolvedValue({ rows: [], count: 0 } as never);

    const result = await repository.getAllCategories(baseParams({ isPublic: false, shopId: "99999999-0000-4000-8000-000000000099" }));

    expect(result.data).toEqual([]);
    expect(result.meta.total).toBe(0);
  });

  it("DB17: retrieves all required category attributes", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [buildModel()], count: 1 } as never);

    await repository.getAllCategories(baseParams());

    expect(findAndCountMock).toHaveBeenCalledWith(
      expect.objectContaining({
        attributes: ["id", "name", "isPublic", "shopId", "createdAt", "updatedAt"],
      }),
    );
  });

  it("DB18: excludes deletedAt from selected attributes", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [buildModel()], count: 1 } as never);

    await repository.getAllCategories(baseParams());

    const attrs = (findAndCountMock.mock.calls[0][0] as any).attributes as string[];
    expect(attrs).not.toContain("deletedAt");
    expect(attrs).not.toContain("deleted_at");
  });

  it("DB19: excludes createdBy from selected attributes", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [buildModel()], count: 1 } as never);

    await repository.getAllCategories(baseParams());

    const attrs = (findAndCountMock.mock.calls[0][0] as any).attributes as string[];
    expect(attrs).not.toContain("createdBy");
    expect(attrs).not.toContain("created_by");
  });

  it("DB20: multiple matching records contain the expected attributes", async () => {
    jest.spyOn(Categories, "findAndCountAll").mockResolvedValue({
      rows: [
        buildModel({ id: "30000000-0000-4000-8000-000000000001", name: "A" }),
        buildModel({ id: "30000000-0000-4000-8000-000000000002", name: "B" }),
      ],
      count: 2,
    } as never);

    const result = await repository.getAllCategories(baseParams());

    expect(result.data).toHaveLength(2);
    expect(result.data[0]).toMatchObject({ id: "30000000-0000-4000-8000-000000000001", name: "A" });
    expect(result.data[1]).toMatchObject({ id: "30000000-0000-4000-8000-000000000002", name: "B" });
    for (const record of result.data) {
      expect(record).not.toHaveProperty("deletedAt");
      expect(record).not.toHaveProperty("createdBy");
    }
  });

  it("DB21: uses the exact supplied transaction", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [], count: 0 } as never);

    await repository.getAllCategories(baseParams(), transaction);

    expect(findAndCountMock).toHaveBeenCalledWith(expect.objectContaining({ transaction }));
  });

  it("DB22: executes without a transaction when undefined is supplied", async () => {
    const findAndCountMock = jest
      .spyOn(Categories, "findAndCountAll")
      .mockResolvedValue({ rows: [], count: 0 } as never);

    await repository.getAllCategories(baseParams(), undefined);

    expect(findAndCountMock).toHaveBeenCalledWith(expect.objectContaining({ transaction: undefined }));
  });
});
