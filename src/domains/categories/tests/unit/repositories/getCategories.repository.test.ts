import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import { Categories } from "../../../../../../src/Infrastructure/postgres-sequelize/models/Categories";
import { GetCategoriesRepository } from "../../../../../../src/domains/categories/repositories/getCategories.repository";

const CATEGORY_ID = "30000000-0000-4000-8000-000000000001";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";
const CREATED_AT = new Date("2026-01-01T00:00:00.000Z");
const UPDATED_AT = new Date("2026-01-02T00:00:00.000Z");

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
    createdBy: null,
    deletedAt: null,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  } as unknown as Categories;
}

describe("GetCategoriesRepository", () => {
  let repository: GetCategoriesRepository;

  beforeEach(() => {
    repository = new GetCategoriesRepository();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("DB01: retrieves a matching category by valid ID", async () => {
    const findOneMock = jest
      .spyOn(Categories, "findOne")
      .mockResolvedValue(buildModel() as never);

    const result = await repository.getOneCategory(CATEGORY_ID);

    expect(findOneMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      id: CATEGORY_ID,
      name: "Electronics",
      isPublic: false,
      shopId: null,
      createdAt: CREATED_AT,
      updatedAt: UPDATED_AT,
    });
  });

  it("DB02: returns null when the category does not exist", async () => {
    jest.spyOn(Categories, "findOne").mockResolvedValue(null as never);

    const result = await repository.getOneCategory(CATEGORY_ID);

    expect(result).toBeNull();
  });

  it("DB03: returns null for a soft-deleted category", async () => {
    const findOneMock = jest
      .spyOn(Categories, "findOne")
      .mockResolvedValue(null as never);

    const result = await repository.getOneCategory(CATEGORY_ID);

    expect(result).toBeNull();
    expect(findOneMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ deletedAt: null }),
      }),
    );
  });

  it("DB04: queries using the supplied category ID", async () => {
    const findOneMock = jest
      .spyOn(Categories, "findOne")
      .mockResolvedValue(buildModel({ shopId: SHOP_ID }) as never);

    await repository.getOneCategory(CATEGORY_ID);

    expect(findOneMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: CATEGORY_ID }),
      }),
    );
  });

  it("DB05: excludes records where deleted_at is not null", async () => {
    const findOneMock = jest
      .spyOn(Categories, "findOne")
      .mockResolvedValue(buildModel() as never);

    await repository.getOneCategory(CATEGORY_ID);

    const options = findOneMock.mock.calls[0][0];
    expect(options?.where).toMatchObject({
      id: CATEGORY_ID,
      deletedAt: null,
    });
  });
});
