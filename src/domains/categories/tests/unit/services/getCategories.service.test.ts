import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import type { GetPermissionService } from "../../../../../../src/cross-cutting/authorization/service/getPermission.service";
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../../../../../src/domains/users/errors/user.errors";
import { CategoryNotFoundError } from "../../../../../../src/domains/categories/errors/category.errors";
import { GetCategoriesRepository } from "../../../../../../src/domains/categories/repositories/getCategories.repository";
import { GetCategoriesService } from "../../../../../../src/domains/categories/services/getCategories.service";
import type { GetCategoryRecord } from "../../../../../../src/domains/categories/types/getCategories.type";
import type { GetOneShopResponse } from "../../../../../../src/domains/shops/response-schemas/getShops.schema";
import type { GetShopsService } from "../../../../../../src/domains/shops/services/getShops.service";
import { ShopNotFoundError } from "../../../../../../src/domains/shops/errors/shop.errors";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const OTHER_USER_ID = "10000000-0000-4000-8000-000000000002";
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
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

function buildShop(
  overrides: Partial<GetOneShopResponse> = {},
): GetOneShopResponse {
  return {
    id: SHOP_ID,
    display_name: "Test Shop",
    description: "Extra shop description",
    status: "verified",
    is_closed: false,
    owner_id: USER_ID,
    created_at: CREATED_AT,
    updated_at: UPDATED_AT,
    ...overrides,
  };
}

describe("GetCategoriesService", () => {
  let getCategoriesService: GetCategoriesService;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let getShopsService: jest.Mocked<GetShopsService>;
  let getCategoriesRepository: jest.Mocked<GetCategoriesRepository>;
  let transaction: Transaction;

  beforeEach(() => {
    transaction = { id: "transaction" } as unknown as Transaction;
    getPermissionService = {
      getPermission: jest.fn(),
      checkRoleHierarchy: jest.fn(),
    } as unknown as jest.Mocked<GetPermissionService>;
    getPermissionService.getPermission.mockResolvedValue(true);

    getShopsService = {
      getOneShop: jest.fn(),
      getAllShops: jest.fn(),
      getShopsByIds: jest.fn(),
    } as unknown as jest.Mocked<GetShopsService>;
    getShopsService.getOneShop.mockResolvedValue(buildShop());

    getCategoriesRepository = {
      getOneCategory: jest.fn(),
    } as unknown as jest.Mocked<GetCategoriesRepository>;
    getCategoriesRepository.getOneCategory.mockResolvedValue(buildRecord());

    getCategoriesService = new GetCategoriesService(
      getPermissionService,
      getShopsService,
      getCategoriesRepository,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("category retrieval and existence", () => {
    it("S01: retrieves an existing category by ID", async () => {
      const record = buildRecord({ isPublic: true });

      const result = await getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      expect(getCategoriesRepository.getOneCategory).toHaveBeenCalledTimes(1);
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
      expect(record.id).toBe(CATEGORY_ID);
    });

    it("passes an external transaction to the repository and does not manage it", async () => {
      await getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
        transaction,
      );

      expect(getCategoriesRepository.getOneCategory).toHaveBeenCalledWith(
        CATEGORY_ID,
        transaction,
      );
    });

    it("S02: throws 404 when the category does not exist", async () => {
      getCategoriesRepository.getOneCategory.mockResolvedValue(null);

      const promise = getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(CategoryNotFoundError);
      await expect(promise).rejects.toMatchObject({ statusCode: 404 });
    });

    it("S03: treats a soft-deleted category as nonexistent and throws 404", async () => {
      getCategoriesRepository.getOneCategory.mockResolvedValue(null);

      const promise = getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(CategoryNotFoundError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
    });

    it("S04: throws 404 before authorization when the repository returns null", async () => {
      getCategoriesRepository.getOneCategory.mockResolvedValue(null);

      const promise = getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(CategoryNotFoundError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
    });

    it("rejects a missing user id before retrieving the category", async () => {
      const promise = getCategoriesService.getOneCategory("", CATEGORY_ID);

      await expect(promise).rejects.toBeInstanceOf(UnauthorizedError);
      expect(getCategoriesRepository.getOneCategory).not.toHaveBeenCalled();
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
    });
  });

  describe("public category authorization", () => {
    it("S05: returns a public category without category.read_one permission", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: true, shopId: null }),
      );

      const result = await getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      expect(result.id).toBe(CATEGORY_ID);
      expect(result.is_public).toBe(true);
    });

    it("S06: returns a public category with category.read_one permission", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: true, shopId: null }),
      );

      const result = await getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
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

    it("S07: does not call the Authorization Service for a public category", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: true }),
      );

      await getCategoriesService.getOneCategory(USER_ID, CATEGORY_ID);

      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
    });

    it("S08: returns a public independent category without calling the Shop Service", async () => {
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: true, shopId: null }),
      );

      const result = await getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
      expect(result.shop).toBeNull();
    });
  });

  describe("private independent category authorization", () => {
    it("S09: returns a private independent category with category.read_one permission", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: false, shopId: null }),
      );

      const result = await getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "category.read_one",
      );
      expect(result).toEqual({
        id: CATEGORY_ID,
        name: "Electronics",
        is_public: false,
        shop: null,
        created_at: CREATED_AT,
        updated_at: UPDATED_AT,
      });
    });

    it("S10: throws 403 for a private independent category without category.read_one", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: false, shopId: null }),
      );

      const promise = getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      await expect(promise).rejects.toMatchObject({ statusCode: 403 });
    });

    it("S11: does not call the Shop Service for a private independent category", async () => {
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: false, shopId: null }),
      );

      await getCategoriesService.getOneCategory(USER_ID, CATEGORY_ID);

      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
    });

    it("S12: does not return category data when authorization fails", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: false, shopId: null }),
      );

      const promise = getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
    });
  });

  describe("private shop category authorization", () => {
    it("S13: returns a private shop category owned by the authenticated user", async () => {
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: false, shopId: SHOP_ID }),
      );
      getShopsService.getOneShop.mockResolvedValue(
        buildShop({ id: SHOP_ID, owner_id: USER_ID }),
      );

      const result = await getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      expect(result).toEqual({
        id: CATEGORY_ID,
        name: "Electronics",
        is_public: false,
        shop: { id: SHOP_ID, display_name: "Test Shop" },
        created_at: CREATED_AT,
        updated_at: UPDATED_AT,
      });
    });

    it("S14: throws 403 for a private shop category owned by another user", async () => {
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: false, shopId: SHOP_ID }),
      );
      getShopsService.getOneShop.mockResolvedValue(
        buildShop({ id: SHOP_ID, owner_id: OTHER_USER_ID }),
      );

      const promise = getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("S15: calls the Shop Service with the category shop id", async () => {
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: false, shopId: SHOP_ID }),
      );

      await getCategoriesService.getOneCategory(USER_ID, CATEGORY_ID);

      expect(getShopsService.getOneShop).toHaveBeenCalledTimes(1);
      expect(getShopsService.getOneShop).toHaveBeenCalledWith(
        USER_ID,
        SHOP_ID,
      );
    });

    it("S16: propagates the existing shop-not-found error", async () => {
      const shopNotFoundError = new ShopNotFoundError();
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: false, shopId: SHOP_ID }),
      );
      getShopsService.getOneShop.mockRejectedValue(shopNotFoundError);

      const promise = getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      await expect(promise).rejects.toBe(shopNotFoundError);
    });

    it("S17: does not require category.read_one permission when the user owns the shop", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: false, shopId: SHOP_ID }),
      );
      getShopsService.getOneShop.mockResolvedValue(
        buildShop({ id: SHOP_ID, owner_id: USER_ID }),
      );

      await getCategoriesService.getOneCategory(USER_ID, CATEGORY_ID);

      expect(getPermissionService.getPermission).not.toHaveBeenCalledWith(
        USER_ID,
        "category.read_one",
      );
    });

    it("S18: does not return category data when the user does not own the shop", async () => {
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: false, shopId: SHOP_ID }),
      );
      getShopsService.getOneShop.mockResolvedValue(
        buildShop({ id: SHOP_ID, owner_id: OTHER_USER_ID }),
      );

      const promise = getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
    });
  });

  describe("response mapping", () => {
    it("S19: maps a public independent category with shop null", async () => {
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: true, shopId: null }),
      );

      const result = await getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      expect(result.shop).toBeNull();
    });

    it("S20: maps an authorized private independent category with shop null", async () => {
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: false, shopId: null }),
      );

      const result = await getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      expect(result.shop).toBeNull();
    });

    it("S21: maps an authorized shop category with shop information", async () => {
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: false, shopId: SHOP_ID }),
      );
      getShopsService.getOneShop.mockResolvedValue(
        buildShop({ id: SHOP_ID, display_name: "Mapped Shop" }),
      );

      const result = await getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      expect(result.shop).toEqual({
        id: SHOP_ID,
        display_name: "Mapped Shop",
      });
    });

    it("S22: maps shop as id and display_name only", async () => {
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: false, shopId: SHOP_ID }),
      );
      getShopsService.getOneShop.mockResolvedValue(
        buildShop({
          id: SHOP_ID,
          display_name: "Test Shop",
          description: "Should not leak",
          status: "partner",
        }),
      );

      const result = await getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      expect(result.shop).toEqual({
        id: SHOP_ID,
        display_name: "Test Shop",
      });
    });

    it("S23: does not expose unnecessary Shop Service fields", async () => {
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({ isPublic: false, shopId: SHOP_ID }),
      );
      getShopsService.getOneShop.mockResolvedValue(buildShop());

      const result = await getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      expect(result.shop).not.toHaveProperty("description");
      expect(result.shop).not.toHaveProperty("status");
      expect(result.shop).not.toHaveProperty("owner_id");
      expect(result.shop).not.toHaveProperty("created_at");
      expect(result.shop).not.toHaveProperty("updated_at");
      expect(Object.keys(result.shop ?? {})).toEqual(["id", "display_name"]);
    });

    it("S24: returns the expected category data when retrieval and authorization succeed", async () => {
      getCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord({
          id: CATEGORY_ID,
          name: "Fashion",
          isPublic: false,
          shopId: SHOP_ID,
          createdAt: CREATED_AT,
          updatedAt: UPDATED_AT,
        }),
      );
      getShopsService.getOneShop.mockResolvedValue(
        buildShop({ id: SHOP_ID, display_name: "Fashion Shop" }),
      );

      const result = await getCategoriesService.getOneCategory(
        USER_ID,
        CATEGORY_ID,
      );

      expect(result).toEqual({
        id: CATEGORY_ID,
        name: "Fashion",
        is_public: false,
        shop: { id: SHOP_ID, display_name: "Fashion Shop" },
        created_at: CREATED_AT,
        updated_at: UPDATED_AT,
      });
    });
  });
});
