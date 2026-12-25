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
import { DeleteCategoriesRepository } from "../../../../../../src/domains/categories/repositories/deleteCategories.repository";

const CATEGORY_ID = "30000000-0000-4000-8000-000000000001";

describe("DeleteCategoriesRepository", () => {
  let repository: DeleteCategoriesRepository;
  let transaction: Transaction;

  beforeEach(() => {
    repository = new DeleteCategoriesRepository();
    transaction = {
      commit: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
      rollback: jest.fn<() => Promise<void>>().mockResolvedValue(undefined),
    } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("DB01: delete category using a valid ID soft-deletes the correct category", async () => {
    const updateMock = jest.spyOn(Categories, "update").mockResolvedValue([1] as never);

    const result = await repository.deleteCategory(CATEGORY_ID, transaction);

    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({ deletedAt: expect.any(Date) }),
      expect.objectContaining({ where: expect.objectContaining({ id: CATEGORY_ID }) }),
    );
    expect(result).toBe(true);
  });

  it("DB02: delete category sets deletedAt instead of physically deleting the row", async () => {
    const updateMock = jest.spyOn(Categories, "update").mockResolvedValue([1] as never);
    const destroySpy = jest.spyOn(Categories, "destroy");

    await repository.deleteCategory(CATEGORY_ID, transaction);

    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(destroySpy).not.toHaveBeenCalled();
  });

  it("DB03: delete category filters out already soft-deleted rows", async () => {
    const updateMock = jest.spyOn(Categories, "update").mockResolvedValue([1] as never);

    await repository.deleteCategory(CATEGORY_ID, transaction);

    expect(updateMock).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ where: expect.objectContaining({ id: CATEGORY_ID, deletedAt: null }) }),
    );
  });

  it("DB04: delete category using nonexistent ID reports no category deleted", async () => {
    jest.spyOn(Categories, "update").mockResolvedValue([0] as never);

    const result = await repository.deleteCategory(CATEGORY_ID, transaction);

    expect(result).toBe(false);
  });

  it("DB05: delete soft-deleted category reports no category deleted", async () => {
    jest.spyOn(Categories, "update").mockResolvedValue([0] as never);

    const result = await repository.deleteCategory(CATEGORY_ID, transaction);

    expect(result).toBe(false);
  });

  it("DB06: delete succeeds returns true", async () => {
    jest.spyOn(Categories, "update").mockResolvedValue([1] as never);

    const result = await repository.deleteCategory(CATEGORY_ID, transaction);

    expect(result).toBe(true);
  });

  it("DB07: repository uses exact supplied transaction", async () => {
    const updateMock = jest.spyOn(Categories, "update").mockResolvedValue([1] as never);

    await repository.deleteCategory(CATEGORY_ID, transaction);

    expect(updateMock).toHaveBeenCalledWith(
      expect.any(Object),
      expect.objectContaining({ transaction }),
    );
  });

  it("DB08: repository does not commit or roll back the supplied transaction", async () => {
    jest.spyOn(Categories, "update").mockResolvedValue([1] as never);

    await repository.deleteCategory(CATEGORY_ID, transaction);

    expect(transaction.commit).not.toHaveBeenCalled();
    expect(transaction.rollback).not.toHaveBeenCalled();
  });

  it("DB09: repository does not commit or roll back the supplied transaction on database failure", async () => {
    jest.spyOn(Categories, "update").mockRejectedValue(new Error("db fail"));

    await expect(repository.deleteCategory(CATEGORY_ID, transaction)).rejects.toThrow("db fail");
    expect(transaction.commit).not.toHaveBeenCalled();
    expect(transaction.rollback).not.toHaveBeenCalled();
  });

  it("DB10: database failure propagates the database error", async () => {
    const err = new Error("db fail");
    jest.spyOn(Categories, "update").mockRejectedValue(err);

    await expect(repository.deleteCategory(CATEGORY_ID, transaction)).rejects.toBe(err);
  });
});
