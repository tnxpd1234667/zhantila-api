import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import { ForbiddenError } from "../../../../../../src/domains/users/errors/user.errors";
import { CategoryNotFoundError } from "../../../../../../src/domains/categories/errors/category.errors";
import { GetCategoriesRepository } from "../../../../../../src/domains/categories/repositories/getCategories.repository";
import { GetCategoriesService } from "../../../../../../src/domains/categories/services/getCategories.service";
import type { GetAllCategories } from "../../../../../../src/domains/categories/request-schemas/getCategories.schema";
import type { GetCategoryRecord } from "../../../../../../src/domains/categories/types/getCategories.type";
import type { GetPermissionService } from "../../../../../../src/cross-cutting/authorization/service/getPermission.service";
import type { GetShopsService } from "../../../../../../src/domains/shops/services/getShops.service";
import { ShopNotFoundError } from "../../../../../../src/domains/shops/errors/shop.errors";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";
const CATEGORY_ID = "30000000-0000-4000-8000-000000000001";
const CATEGORY_ID_2 = "30000000-0000-4000-8000-000000000002";
const CREATED_AT = new Date("2026-01-01T00:00:00.000Z");
const UPDATED_AT = new Date("2026-01-02T00:00:00.000Z");

function buildPayload(overrides: Partial<GetAllCategories> = {}): GetAllCategories {
  return {
    page: 1,
    limit: 10,
    sort: "created_at",
    order: "desc",
    is_public: false,
    ...overrides,
  } as GetAllCategories;
}

function buildRecord(overrides: Partial<GetCategoryRecord> = {}): GetCategoryRecord {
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

function buildShopModel(overrides: Partial<{ id: string; displayName: string }> = {}) {
  return {
    id: SHOP_ID,
    displayName: "Test Shop",
    ...overrides,
  } as any;
}

describe("GetCategoriesService.getAllCategories", () => {
  let service: GetCategoriesService;
  let getCategoriesRepository: jest.Mocked<GetCategoriesRepository>;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let getShopsService: jest.Mocked<GetShopsService>;
  let transaction: Transaction;

  beforeEach(() => {
    transaction = { id: "tx" } as unknown as Transaction;

    getCategoriesRepository = {
      getOneCategory: jest.fn(),
      getAllCategories: jest.fn(),
    } as unknown as jest.Mocked<GetCategoriesRepository>;
    getCategoriesRepository.getAllCategories.mockResolvedValue({
      data: [],
      meta: { page: 1, limit: 10, total: 0 },
    } as any);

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
    getShopsService.getShopsByIds.mockResolvedValue([buildShopModel()]);

    service = new GetCategoriesService(
      getCategoriesRepository,
      getPermissionService,
      getShopsService,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("public independent category retrieval", () => {
    it("S01: request with is_public true retrieves public independent categories", async () => {
      getCategoriesRepository.getAllCategories.mockResolvedValue({
        data: [buildRecord({ isPublic: true, shopId: null })],
        meta: { page: 1, limit: 10, total: 1 },
      } as any);

      const result = await service.getAllCategories(buildPayload({ is_public: true }), undefined);

      expect(getCategoriesRepository.getAllCategories).toHaveBeenCalledWith(
        expect.objectContaining({ isPublic: true, shopId: null }),
        undefined,
      );
      expect(result.data).toHaveLength(1);
      expect(result.data[0].is_public).toBe(true);
    });

    it("S02: public retrieval does not require category.read_all permission", async () => {
      await service.getAllCategories(buildPayload({ is_public: true }), undefined);

      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
    });

    it("S03: public retrieval does not require shop ownership verification", async () => {
      await service.getAllCategories(buildPayload({ is_public: true }), USER_ID);

      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
      expect(getShopsService.getShopsByIds).not.toHaveBeenCalled();
    });

    it("S04: public retrieval returns only non-shop categories (passes shopId null)", async () => {
      await service.getAllCategories(buildPayload({ is_public: true }), undefined);

      expect(getCategoriesRepository.getAllCategories).toHaveBeenCalledWith(
        expect.objectContaining({ isPublic: true, shopId: null }),
        undefined,
      );
    });

    it("S05: no matching categories returns an empty array", async () => {
      getCategoriesRepository.getAllCategories.mockResolvedValue({
        data: [],
        meta: { page: 1, limit: 10, total: 0 },
      } as any);

      const result = await service.getAllCategories(buildPayload({ is_public: true }), undefined);

      expect(result.data).toEqual([]);
      expect(result.meta.total).toBe(0);
    });

    it("S06: undefined request values are removed before repository invocation", async () => {
      const payload = buildPayload({ is_public: true, search: undefined, shop_id: undefined }) as any;

      await service.getAllCategories(payload, undefined);

      const calledWith = getCategoriesRepository.getAllCategories.mock.calls[0][0] as any;
      expect(Object.values(calledWith).every((v) => v !== undefined)).toBe(true);
      expect(calledWith).not.toHaveProperty("search");
    });
  });

  describe("private independent category retrieval", () => {
    it("S07: request without shop_id and with category.read_all permission retrieves private independent categories", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getCategoriesRepository.getAllCategories.mockResolvedValue({
        data: [buildRecord({ isPublic: false, shopId: null })],
        meta: { page: 1, limit: 10, total: 1 },
      } as any);

      const result = await service.getAllCategories(buildPayload({ is_public: false }), USER_ID);

      expect(getCategoriesRepository.getAllCategories).toHaveBeenCalledWith(
        expect.objectContaining({ isPublic: false, shopId: null }),
        undefined,
      );
      expect(result.data[0].is_public).toBe(false);
    });

    it("S08: request without shop_id and without permission throws ForbiddenError (403)", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      await expect(
        service.getAllCategories(buildPayload({ is_public: false }), USER_ID),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("S09: permission check uses the authenticated user's ID and category.read_all", async () => {
      await service.getAllCategories(buildPayload({ is_public: false }), USER_ID);

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(USER_ID, "category.read_all");
    });

    it("S10: permission denial prevents repository invocation", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      await expect(
        service.getAllCategories(buildPayload({ is_public: false }), USER_ID),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(getCategoriesRepository.getAllCategories).not.toHaveBeenCalled();
    });

    it("S11: permission grant does not invoke Shops service", async () => {
      await service.getAllCategories(buildPayload({ is_public: false }), USER_ID);

      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
      expect(getShopsService.getShopsByIds).not.toHaveBeenCalled();
    });

    it("S12: no matching private categories returns an empty array", async () => {
      getCategoriesRepository.getAllCategories.mockResolvedValue({
        data: [],
        meta: { page: 2, limit: 10, total: 0 },
      } as any);

      const result = await service.getAllCategories(buildPayload({ is_public: false, page: 2 }), USER_ID);

      expect(result.data).toEqual([]);
    });
  });

  describe("shop category retrieval - public access", () => {
    it("S13: unauthenticated requester can retrieve categories belonging to an existing shop", async () => {
      getCategoriesRepository.getAllCategories.mockResolvedValue({
        data: [buildRecord({ isPublic: false, shopId: SHOP_ID, shop: { id: SHOP_ID, displayName: "Test Shop" } })],
        meta: { page: 1, limit: 10, total: 1 },
      } as any);

      const result = await service.getAllCategories(buildPayload({ is_public: false, shop_id: SHOP_ID }), undefined);

      expect(result.data).toHaveLength(1);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
    });

    it("S14: authenticated buyer who does not own the requested shop can retrieve its categories", async () => {
      getCategoriesRepository.getAllCategories.mockResolvedValue({
        data: [buildRecord({ isPublic: false, shopId: SHOP_ID, shop: { id: SHOP_ID, displayName: "Test Shop" } })],
        meta: { page: 1, limit: 10, total: 1 },
      } as any);

      const result = await service.getAllCategories(buildPayload({ is_public: false, shop_id: SHOP_ID }), "other-user");

      expect(result.data[0].shop?.id).toBe(SHOP_ID);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
    });

    it("S15: Shops service receives the correct shop ID", async () => {
      await service.getAllCategories(buildPayload({ is_public: false, shop_id: SHOP_ID }), undefined);

      expect(getShopsService.getShopsByIds).toHaveBeenCalledWith([SHOP_ID], undefined);
    });

    it("S16: missing shop propagates the existing ShopNotFoundError", async () => {
      getShopsService.getShopsByIds.mockResolvedValue([]);

      await expect(
        service.getAllCategories(buildPayload({ is_public: false, shop_id: SHOP_ID }), undefined),
      ).rejects.toBeInstanceOf(ShopNotFoundError);
    });

    it("S17: shop existence verification occurs before category repository retrieval", async () => {
      await service.getAllCategories(buildPayload({ is_public: false, shop_id: SHOP_ID }), undefined);

      const shopOrder = getShopsService.getShopsByIds.mock.invocationCallOrder[0];
      const repoOrder = getCategoriesRepository.getAllCategories.mock.invocationCallOrder[0];
      expect(shopOrder).toBeLessThan(repoOrder);
    });

    it("S18: shop category retrieval does not require category.read_all permission or shop ownership verification", async () => {
      await service.getAllCategories(buildPayload({ is_public: false, shop_id: SHOP_ID }), undefined);

      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
    });

    it("S19: shop with no categories returns an empty array", async () => {
      getCategoriesRepository.getAllCategories.mockResolvedValue({
        data: [],
        meta: { page: 1, limit: 10, total: 0 },
      } as any);

      const result = await service.getAllCategories(buildPayload({ is_public: false, shop_id: SHOP_ID }), undefined);

      expect(result.data).toEqual([]);
    });

    it("S20: repository receives the correct shop ID", async () => {
      await service.getAllCategories(buildPayload({ is_public: false, shop_id: SHOP_ID }), undefined);

      expect(getCategoriesRepository.getAllCategories).toHaveBeenCalledWith(
        expect.objectContaining({ shopId: SHOP_ID, isPublic: false }),
        undefined,
      );
    });
  });

  describe("shop information mapping", () => {
    it("S21: successfully retrieved categories trigger the required Shops service lookup", async () => {
      getCategoriesRepository.getAllCategories.mockResolvedValue({
        data: [buildRecord({ isPublic: false, shopId: SHOP_ID, shop: null })],
        meta: { page: 1, limit: 10, total: 1 },
      } as any);

      await service.getAllCategories(buildPayload({ is_public: false, shop_id: SHOP_ID }), undefined);

      expect(getShopsService.getShopsByIds).toHaveBeenCalledTimes(1);
    });

    it("S22: shop information is mapped into category responses", async () => {
      getCategoriesRepository.getAllCategories.mockResolvedValue({
        data: [buildRecord({ isPublic: false, shopId: SHOP_ID, shop: null })],
        meta: { page: 1, limit: 10, total: 1 },
      } as any);
      getShopsService.getShopsByIds.mockResolvedValue([buildShopModel({ id: SHOP_ID, displayName: "Mapped Shop" })]);

      const result = await service.getAllCategories(buildPayload({ is_public: false, shop_id: SHOP_ID }), undefined);

      expect(result.data[0].shop).toEqual({ id: SHOP_ID, display_name: "Mapped Shop" });
    });

    it("S23: multiple categories belonging to the same shop receive the correct shop information", async () => {
      getCategoriesRepository.getAllCategories.mockResolvedValue({
        data: [
          buildRecord({ id: CATEGORY_ID, shopId: SHOP_ID, isPublic: false }),
          buildRecord({ id: CATEGORY_ID_2, shopId: SHOP_ID, isPublic: false, name: "Books" }),
        ],
        meta: { page: 1, limit: 10, total: 2 },
      } as any);
      getShopsService.getShopsByIds.mockResolvedValue([buildShopModel({ id: SHOP_ID, displayName: "Same Shop" })]);

      const result = await service.getAllCategories(buildPayload({ is_public: false, shop_id: SHOP_ID }), undefined);

      expect(result.data[0].shop).toEqual({ id: SHOP_ID, display_name: "Same Shop" });
      expect(result.data[1].shop).toEqual({ id: SHOP_ID, display_name: "Same Shop" });
    });

    it("S24: missing shop information is handled according to existing error contract", async () => {
      getShopsService.getShopsByIds.mockResolvedValue([]);

      await expect(
        service.getAllCategories(buildPayload({ is_public: false, shop_id: SHOP_ID }), undefined),
      ).rejects.toBeInstanceOf(ShopNotFoundError);
    });

    it("S25: shop mapping returns only id and display_name", async () => {
      getCategoriesRepository.getAllCategories.mockResolvedValue({
        data: [buildRecord({ isPublic: false, shopId: SHOP_ID })],
        meta: { page: 1, limit: 10, total: 1 },
      } as any);
      getShopsService.getShopsByIds.mockResolvedValue([
        { id: SHOP_ID, displayName: "Shop", description: "secret", ownerId: "x" } as any,
      ]);

      const result = await service.getAllCategories(buildPayload({ is_public: false, shop_id: SHOP_ID }), undefined);

      expect(result.data[0].shop).toEqual({ id: SHOP_ID, display_name: "Shop" });
      expect(Object.keys(result.data[0].shop ?? {})).toEqual(["id", "display_name"]);
    });
  });

  describe("response and error handling", () => {
    it("S26: successful retrieval returns the expected response structure", async () => {
      getCategoriesRepository.getAllCategories.mockResolvedValue({
        data: [buildRecord({ isPublic: true })],
        meta: { page: 1, limit: 10, total: 1 },
      } as any);

      const result = await service.getAllCategories(buildPayload({ is_public: true }), undefined);

      expect(result).toEqual({
        data: [
          {
            id: CATEGORY_ID,
            name: "Electronics",
            is_public: true,
            shop: null,
            created_at: CREATED_AT,
            updated_at: UPDATED_AT,
          },
        ],
        meta: { page: 1, limit: 10, total: 1 },
      });
    });

    it("S27: response does not contain deletedAt or createdBy", async () => {
      getCategoriesRepository.getAllCategories.mockResolvedValue({
        data: [buildRecord({ isPublic: true })],
        meta: { page: 1, limit: 10, total: 1 },
      } as any);

      const result = await service.getAllCategories(buildPayload({ is_public: true }), undefined);

      expect(result.data[0]).not.toHaveProperty("deletedAt");
      expect(result.data[0]).not.toHaveProperty("deleted_at");
      expect(result.data[0]).not.toHaveProperty("createdBy");
      expect(result.data[0]).not.toHaveProperty("created_by");
    });

    it("S28: repository retrieval failures are handled according to existing conventions", async () => {
      const err = new Error("db fail");
      getCategoriesRepository.getAllCategories.mockRejectedValue(err);

      await expect(
        service.getAllCategories(buildPayload({ is_public: true }), undefined),
      ).rejects.toBe(err);
    });

    it("S29: Shops service failures are handled according to existing conventions", async () => {
      const err = new Error("shop fail");
      getShopsService.getShopsByIds.mockRejectedValue(err);

      await expect(
        service.getAllCategories(buildPayload({ is_public: false, shop_id: SHOP_ID }), undefined),
      ).rejects.toBe(err);
    });

    it("S30: multiple matching categories are returned without losing records", async () => {
      getCategoriesRepository.getAllCategories.mockResolvedValue({
        data: [
          buildRecord({ id: CATEGORY_ID, name: "A" }),
          buildRecord({ id: CATEGORY_ID_2, name: "B" }),
        ],
        meta: { page: 1, limit: 10, total: 2 },
      } as any);

      const result = await service.getAllCategories(buildPayload({ is_public: true }), undefined);

      expect(result.data).toHaveLength(2);
      expect(result.data.map((c) => c.id)).toEqual([CATEGORY_ID, CATEGORY_ID_2]);
    });
  });

  describe("transaction propagation", () => {
    it("S31: supplied transaction is passed unchanged to the repository", async () => {
      await service.getAllCategories(buildPayload({ is_public: true }), undefined, transaction);

      expect(getCategoriesRepository.getAllCategories).toHaveBeenCalledWith(
        expect.any(Object),
        transaction,
      );
    });

    it("S32: when no transaction is supplied, undefined is passed to the repository", async () => {
      await service.getAllCategories(buildPayload({ is_public: true }), undefined);

      expect(getCategoriesRepository.getAllCategories).toHaveBeenCalledWith(
        expect.any(Object),
        undefined,
      );
    });

    it("S33: multiple categories are mapped without unnecessary duplicate shop lookups", async () => {
      getCategoriesRepository.getAllCategories.mockResolvedValue({
        data: [
          buildRecord({ id: CATEGORY_ID, shopId: SHOP_ID, isPublic: false }),
          buildRecord({ id: CATEGORY_ID_2, shopId: SHOP_ID, isPublic: false }),
        ],
        meta: { page: 1, limit: 10, total: 2 },
      } as any);

      await service.getAllCategories(buildPayload({ is_public: false, shop_id: SHOP_ID }), undefined);

      expect(getShopsService.getShopsByIds).toHaveBeenCalledTimes(1);
    });

    it("S34: undefined values are removed from the payload before repository invocation", async () => {
      const payload = { page: 1, limit: 10, sort: "created_at", order: "desc", is_public: true, search: undefined } as any;

      await service.getAllCategories(payload, undefined);

      const calledWith = getCategoriesRepository.getAllCategories.mock.calls[0][0] as any;
      expect("search" in calledWith).toBe(false);
    });

    it("S35: public retrieval passes the supplied transaction unchanged", async () => {
      await service.getAllCategories(buildPayload({ is_public: true }), undefined, transaction);

      expect(getCategoriesRepository.getAllCategories).toHaveBeenCalledWith(expect.any(Object), transaction);
    });

    it("S36: private independent retrieval passes the supplied transaction unchanged", async () => {
      await service.getAllCategories(buildPayload({ is_public: false }), USER_ID, transaction);

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(USER_ID, "category.read_all");
      expect(getCategoriesRepository.getAllCategories).toHaveBeenCalledWith(expect.any(Object), transaction);
    });

    it("S37: shop retrieval passes the supplied transaction unchanged", async () => {
      await service.getAllCategories(buildPayload({ is_public: false, shop_id: SHOP_ID }), undefined, transaction);

      expect(getShopsService.getShopsByIds).toHaveBeenCalledWith([SHOP_ID], transaction);
      expect(getCategoriesRepository.getAllCategories).toHaveBeenCalledWith(expect.any(Object), transaction);
    });
  });
});
