import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import { CategoryNotFoundError } from "../../../../../../src/domains/categories/errors/category.errors";
import { GetCategoriesRepository } from "../../../../../../src/domains/categories/repositories/getCategories.repository";
import { GetCategoriesService } from "../../../../../../src/domains/categories/services/getCategories.service";
import type { GetCategoryRecord } from "../../../../../../src/domains/categories/types/getCategories.type";
import type { GetPermissionService } from "../../../../../../src/cross-cutting/authorization/service/getPermission.service";
import type { GetShopsService } from "../../../../../../src/domains/shops/services/getShops.service";

const CATEGORY_ID = "30000000-0000-4000-8000-000000000001";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";
const CREATED_AT = new Date("2026-01-01T00:00:00.000Z");
const UPDATED_AT = new Date("2026-01-02T00:00:00.000Z");

function buildRecord(
  overrides: Partial<GetCategoryRecord> = {},
): GetCategoryRecord {
  return {
    id: CATEGORY_ID,
    name: "Electronics",
    isPublic: true,
    shopId: null,
    shop: null,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

describe("GetCategoriesService", () => {
  let getCategoriesService: GetCategoriesService;
  let getCategoriesRepository: jest.Mocked<GetCategoriesRepository>;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let getShopsService: jest.Mocked<GetShopsService>;
  let transaction: Transaction;

  beforeEach(() => {
    transaction = { id: "transaction" } as unknown as Transaction;

    getCategoriesRepository = {
      getOneCategory: jest.fn(),
      getAllCategories: jest.fn(),
    } as unknown as jest.Mocked<GetCategoriesRepository>;
    getCategoriesRepository.getOneCategory.mockResolvedValue(buildRecord());

    getPermissionService = {
      getPermission: jest.fn(),
      checkRoleHierarchy: jest.fn(),
    } as unknown as jest.Mocked<GetPermissionService>;

    getShopsService = {
      getOneShop: jest.fn(),
      getAllShops: jest.fn(),
      getShopsByIds: jest.fn(),
    } as unknown as jest.Mocked<GetShopsService>;

    getCategoriesService = new GetCategoriesService(
      getCategoriesRepository,
      getPermissionService,
      getShopsService,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("returns an existing public category", async () => {
    const result = await getCategoriesService.getOneCategory(CATEGORY_ID);

    expect(getCategoriesRepository.getOneCategory).toHaveBeenCalledWith(
      CATEGORY_ID,
      undefined,
    );
    expect(result).toEqual({
      id: CATEGORY_ID,
      name: "Electronics",
      is_public: true,
      shop: null,
      created_at: CREATED_AT,
      updated_at: UPDATED_AT,
    });
  });

  it("allows unauthenticated/public reads of a public category (no user id required)", async () => {
    getCategoriesRepository.getOneCategory.mockResolvedValue(
      buildRecord({ isPublic: true, shopId: null, shop: null }),
    );

    const result = await getCategoriesService.getOneCategory(CATEGORY_ID);

    expect(result.is_public).toBe(true);
    expect(result.shop).toBeNull();
  });

  it("allows reading a shop-owned category without ownership or permission checks", async () => {
    getCategoriesRepository.getOneCategory.mockResolvedValue(
      buildRecord({
        isPublic: false,
        shopId: SHOP_ID,
        shop: { id: SHOP_ID, displayName: "Owner Shop" },
      }),
    );

    const result = await getCategoriesService.getOneCategory(CATEGORY_ID);

    expect(result).toEqual({
      id: CATEGORY_ID,
      name: "Electronics",
      is_public: false,
      shop: { id: SHOP_ID, display_name: "Owner Shop" },
      created_at: CREATED_AT,
      updated_at: UPDATED_AT,
    });
    expect(getPermissionService.getPermission).not.toHaveBeenCalled();
    expect(getShopsService.getOneShop).not.toHaveBeenCalled();
  });

  it("returns shop-owned category for any reader context (including non-owner/buyer)", async () => {
    getCategoriesRepository.getOneCategory.mockResolvedValue(
      buildRecord({
        isPublic: false,
        shopId: SHOP_ID,
        shop: { id: SHOP_ID, displayName: "Another Shop" },
      }),
    );

    const result = await getCategoriesService.getOneCategory(CATEGORY_ID);

    expect(result.shop).toEqual({ id: SHOP_ID, display_name: "Another Shop" });
  });

  it("passes an external transaction to the repository", async () => {
    await getCategoriesService.getOneCategory(CATEGORY_ID, transaction);

    expect(getCategoriesRepository.getOneCategory).toHaveBeenCalledWith(
      CATEGORY_ID,
      transaction,
    );
  });

  it("throws 404 when the category does not exist", async () => {
    getCategoriesRepository.getOneCategory.mockResolvedValue(null);

    const promise = getCategoriesService.getOneCategory(CATEGORY_ID);

    await expect(promise).rejects.toBeInstanceOf(CategoryNotFoundError);
    await expect(promise).rejects.toMatchObject({ statusCode: 404 });
  });

  it("treats a soft-deleted category as nonexistent", async () => {
    getCategoriesRepository.getOneCategory.mockResolvedValue(null);

    await expect(
      getCategoriesService.getOneCategory(CATEGORY_ID),
    ).rejects.toBeInstanceOf(CategoryNotFoundError);
  });

  it("maps shop summary to id and display_name only", async () => {
    getCategoriesRepository.getOneCategory.mockResolvedValue(
      buildRecord({
        isPublic: false,
        shopId: SHOP_ID,
        shop: { id: SHOP_ID, displayName: "Mapped Shop" },
      }),
    );

    const result = await getCategoriesService.getOneCategory(CATEGORY_ID);

    expect(result.shop).toEqual({ id: SHOP_ID, display_name: "Mapped Shop" });
    expect(Object.keys(result.shop ?? {})).toEqual(["id", "display_name"]);
  });
});
