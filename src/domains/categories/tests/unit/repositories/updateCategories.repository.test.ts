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
import { UpdateCategoriesRepository } from "../../../../../../src/domains/categories/repositories/updateCategories.repository";

const CATEGORY_ID = "30000000-0000-4000-8000-000000000001";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";
const CREATED_AT = new Date("2026-01-01T00:00:00.000Z");
const UPDATED_AT = new Date("2026-01-02T00:00:00.000Z");

function buildModel(overrides: Record<string, unknown> = {}) {
  return {
    id: CATEGORY_ID,
    name: "Electronics",
    isPublic: false,
    shopId: null,
    createdBy: "10000000-0000-4000-8000-000000000001",
    deletedAt: null,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  } as unknown as Categories;
}

describe("UpdateCategoriesRepository", () => {
  let repository: UpdateCategoriesRepository;
  let transaction: Transaction;

  beforeEach(() => {
    repository = new UpdateCategoriesRepository();
    transaction = { id: "tx" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("DB01: update category using a valid ID updates correct category", async () => {
    const updateMock = jest
      .spyOn(Categories, "update")
      .mockResolvedValue([1, [buildModel({ name: "New" })]] as never);

    const result = await repository.updateCategory(
      CATEGORY_ID,
      { name: "New" },
      transaction,
    );

    expect(updateMock).toHaveBeenCalledWith(
      { name: "New" },
      expect.objectContaining({ where: expect.objectContaining({ id: CATEGORY_ID }) }),
    );
    expect(result?.id).toBe(CATEGORY_ID);
  });

  it("DB02: update category name persists correctly", async () => {
    const updateMock = jest
      .spyOn(Categories, "update")
      .mockResolvedValue([1, [buildModel({ name: "Books" })]] as never);

    const result = await repository.updateCategory(CATEGORY_ID, { name: "Books" }, transaction);

    expect(updateMock).toHaveBeenCalledWith({ name: "Books" }, expect.any(Object));
    expect(result?.name).toBe("Books");
  });

  it("DB03: update category visibility persists correctly", async () => {
    const updateMock = jest
      .spyOn(Categories, "update")
      .mockResolvedValue([1, [buildModel({ isPublic: true })]] as never);

    const result = await repository.updateCategory(CATEGORY_ID, { isPublic: true }, transaction);

    expect(updateMock).toHaveBeenCalledWith({ isPublic: true }, expect.any(Object));
    expect(result?.isPublic).toBe(true);
  });

  it("DB05: update multiple permitted attributes updates all supplied attributes", async () => {
    const updateMock = jest
      .spyOn(Categories, "update")
      .mockResolvedValue([1, [buildModel({ name: "Books", isPublic: true })]] as never);

    await repository.updateCategory(CATEGORY_ID, { name: "Books", isPublic: true }, transaction);

    expect(updateMock).toHaveBeenCalledWith({ name: "Books", isPublic: true }, expect.any(Object));
  });

  it("DB06: update category using nonexistent ID reports no category updated", async () => {
    jest.spyOn(Categories, "update").mockResolvedValue([0, []] as never);

    const result = await repository.updateCategory(CATEGORY_ID, { name: "X" }, transaction);

    expect(result).toBeNull();
  });

  it("DB07: update soft-deleted category is not updated (filters deletedAt null)", async () => {
    const updateMock = jest
      .spyOn(Categories, "update")
      .mockResolvedValue([0, []] as never);

    await repository.updateCategory(CATEGORY_ID, { name: "X" }, transaction);

    expect(updateMock).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ where: expect.objectContaining({ id: CATEGORY_ID, deletedAt: null }) }),
    );
  });

  it("DB08: update category without changing unspecified attributes passes only supplied changes", async () => {
    const updateMock = jest
      .spyOn(Categories, "update")
      .mockResolvedValue([1, [buildModel({ name: "OnlyName" })]] as never);

    await repository.updateCategory(CATEGORY_ID, { name: "OnlyName" }, transaction);

    expect(updateMock).toHaveBeenCalledWith({ name: "OnlyName" }, expect.any(Object));
  });

  it("DB09: update succeeds returns updated category per contract", async () => {
    jest.spyOn(Categories, "update").mockResolvedValue([
      1,
      [buildModel({ name: "Updated", isPublic: true, shopId: SHOP_ID, updatedAt: UPDATED_AT })],
    ] as never);

    const result = await repository.updateCategory(CATEGORY_ID, { name: "Updated" }, transaction);

    expect(result).toEqual({
      id: CATEGORY_ID,
      name: "Updated",
      isPublic: true,
      shopId: SHOP_ID,
      createdAt: CREATED_AT,
      updatedAt: UPDATED_AT,
    });
  });

  it("DB10: updated record excludes deletedAt and createdBy", async () => {
    jest.spyOn(Categories, "update").mockResolvedValue([1, [buildModel()]] as never);

    const result = await repository.updateCategory(CATEGORY_ID, { name: "X" }, transaction);

    expect(result).not.toHaveProperty("deletedAt");
    expect(result).not.toHaveProperty("createdBy");
  });

  it("DB11: database update fails propagates database error", async () => {
    const err = new Error("db fail");
    jest.spyOn(Categories, "update").mockRejectedValue(err);

    await expect(repository.updateCategory(CATEGORY_ID, { name: "X" }, transaction)).rejects.toBe(err);
  });

  it("DB12: repository receives a transaction and uses exact supplied transaction", async () => {
    const updateMock = jest
      .spyOn(Categories, "update")
      .mockResolvedValue([1, [buildModel()]] as never);

    await repository.updateCategory(CATEGORY_ID, { name: "X" }, transaction);

    expect(updateMock).toHaveBeenCalledWith(expect.any(Object), expect.objectContaining({ transaction, returning: true }));
  });

  it("DB13: repository receives undefined transaction executes without a transaction", async () => {
    const updateMock = jest
      .spyOn(Categories, "update")
      .mockResolvedValue([1, [buildModel()]] as never);

    await repository.updateCategory(CATEGORY_ID, { name: "X" }, undefined);

    expect(updateMock).toHaveBeenCalledWith(expect.any(Object), expect.objectContaining({ transaction: undefined }));
  });
});
