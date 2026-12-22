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
import { CreateCategoriesRepository } from "../../../../../../src/domains/categories/repositories/createCategories.repository";
import type { CreateCategoryRepositoryParams } from "../../../../../../src/domains/categories/types/createCategories.type";

const CATEGORY_ID = "30000000-0000-4000-8000-000000000001";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";
const USER_ID = "10000000-0000-4000-8000-000000000001";

function buildParams(
  overrides: Partial<CreateCategoryRepositoryParams> = {},
): CreateCategoryRepositoryParams {
  return {
    id: CATEGORY_ID,
    name: "Electronics",
    isPublic: false,
    shopId: null,
    createdBy: USER_ID,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

function buildModel(
  overrides: Partial<{
    id: string;
    name: string;
    isPublic: boolean;
    shopId: string | null;
    createdBy: string | null;
    deletedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }> = {},
) {
  return {
    id: CATEGORY_ID,
    name: "Electronics",
    isPublic: false,
    shopId: null,
    createdBy: USER_ID,
    deletedAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  } as unknown as Categories;
}

describe("CreateCategoriesRepository", () => {
  let repository: CreateCategoriesRepository;
  let transaction: Transaction;

  beforeEach(() => {
    repository = new CreateCategoriesRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("DB01: creates a category with valid attributes", async () => {
    const createMock = jest
      .spyOn(Categories, "create")
      .mockResolvedValue(buildModel() as never);

    const result = await repository.createCategory(
      buildParams(),
      transaction,
    );

    expect(result).toEqual({
      id: CATEGORY_ID,
      name: "Electronics",
      isPublic: false,
      shopId: null,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    });
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledWith(
      {
        id: CATEGORY_ID,
        name: "Electronics",
        isPublic: false,
        shopId: null,
        createdBy: USER_ID,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      },
      { transaction },
    );
  });

  it("DB02: uses the supplied transaction when creating a category", async () => {
    const createMock = jest
      .spyOn(Categories, "create")
      .mockResolvedValue(buildModel({ shopId: SHOP_ID }) as never);

    await repository.createCategory(
      buildParams({ shopId: SHOP_ID }),
      transaction,
    );

    expect(createMock.mock.calls[0][1]).toEqual({ transaction });
  });

  it("DB03: retrieves a category with selected attributes excluding deleted_at and created_by", async () => {
    const findByPkMock = jest
      .spyOn(Categories, "findByPk")
      .mockResolvedValue(
        buildModel({
          name: "Fashion",
          isPublic: true,
          shopId: SHOP_ID,
        }) as never,
      );

    const result = await repository.getOneCategory(
      CATEGORY_ID,
      transaction,
    );

    expect(findByPkMock).toHaveBeenCalledTimes(1);
    expect(findByPkMock).toHaveBeenCalledWith(CATEGORY_ID, {
      attributes: [
        "id",
        "name",
        "isPublic",
        "shopId",
        "createdAt",
        "updatedAt",
      ],
      transaction,
    });

    const options = findByPkMock.mock.calls[0][1];
    const attributes = Array.isArray(options?.attributes)
      ? options.attributes
      : [];

    expect(attributes).toContain("createdAt");
    expect(attributes).not.toContain("deletedAt");
    expect(attributes).not.toContain("createdBy");
    expect(attributes).not.toContain("deleted_at");
    expect(attributes).not.toContain("created_by");

    expect(result).toEqual({
      id: CATEGORY_ID,
      name: "Fashion",
      isPublic: true,
      shopId: SHOP_ID,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    });
  });

  it("DB04: propagates database creation failures", async () => {
    const databaseError = new Error("insert failed");
    jest.spyOn(Categories, "create").mockRejectedValue(databaseError as never);

    const promise = repository.createCategory(
      buildParams(),
      transaction,
    );

    await expect(promise).rejects.toBe(databaseError);
  });
});
