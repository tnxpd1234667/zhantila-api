import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { GetPermissionService } from "../../../../../../src/cross-cutting/authorization/service/getPermission.service";
import { ForbiddenError } from "../../../../../../src/domains/users/errors/user.errors";
import { CategoryNotFoundError } from "../../../../../../src/domains/categories/errors/category.errors";
import { ShopNotFoundError } from "../../../../../../src/domains/shops/errors/shop.errors";
import type { GetCategoriesService } from "../../../../../../src/domains/categories/services/getCategories.service";
import type { GetShopsService } from "../../../../../../src/domains/shops/services/getShops.service";
import { UpdateCategoriesRepository } from "../../../../../../src/domains/categories/repositories/updateCategories.repository";
import { UpdateCategoriesService } from "../../../../../../src/domains/categories/services/updateCategories.service";
import type { CategoryWithShop } from "../../../../../../src/domains/categories/response-schemas/getCategories.schema";
import type { CategoryRecord } from "../../../../../../src/domains/categories/types/createCategories.type";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const OTHER_USER_ID = "10000000-0000-4000-8000-000000000002";
const CATEGORY_ID = "30000000-0000-4000-8000-000000000001";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";

function buildCategory(overrides: Partial<CategoryWithShop> = {}): CategoryWithShop {
  return {
    id: CATEGORY_ID,
    name: "Old",
    is_public: true,
    shop: null,
    created_at: new Date("2026-01-01T00:00:00.000Z"),
    updated_at: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

function buildShopModel(overrides: Record<string, unknown> = {}) {
  return {
    id: SHOP_ID,
    ownerId: USER_ID,
    displayName: "Shop",
    deletedAt: null,
    ...overrides,
  } as any;
}

function buildUpdatedRecord(overrides: Partial<CategoryRecord> = {}): CategoryRecord {
  return {
    id: CATEGORY_ID,
    name: "Updated",
    isPublic: true,
    shopId: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-02T00:00:00.000Z"),
    ...overrides,
  };
}

describe("UpdateCategoriesService", () => {
  let service: UpdateCategoriesService;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let getCategoriesService: jest.Mocked<GetCategoriesService>;
  let getShopsService: jest.Mocked<GetShopsService>;
  let updateCategoriesRepository: jest.Mocked<UpdateCategoriesRepository>;
  let sequelize: { transaction: jest.MockedFunction<() => Promise<Transaction>> };
  let transaction: Transaction;
  let commitMock: jest.MockedFunction<() => Promise<void>>;
  let rollbackMock: jest.MockedFunction<() => Promise<void>>;

  beforeEach(() => {
    commitMock = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
    rollbackMock = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
    transaction = { commit: commitMock, rollback: rollbackMock } as unknown as Transaction;
    const transactionMock = jest.fn<() => Promise<Transaction>>().mockResolvedValue(transaction);
    sequelize = { transaction: transactionMock };

    getPermissionService = {
      getPermission: jest.fn(),
      checkRoleHierarchy: jest.fn(),
    } as unknown as jest.Mocked<GetPermissionService>;
    getPermissionService.getPermission.mockResolvedValue(true);

    getCategoriesService = {
      getOneCategory: jest.fn(),
      getAllCategories: jest.fn(),
    } as unknown as jest.Mocked<GetCategoriesService>;
    getCategoriesService.getOneCategory.mockResolvedValue(buildCategory());

    getShopsService = {
      getOneShop: jest.fn(),
      getAllShops: jest.fn(),
      getShopsByIds: jest.fn(),
    } as unknown as jest.Mocked<GetShopsService>;
    getShopsService.getShopsByIds.mockResolvedValue([buildShopModel()]);

    updateCategoriesRepository = {
      updateCategory: jest.fn(),
    } as unknown as jest.Mocked<UpdateCategoriesRepository>;
    updateCategoriesRepository.updateCategory.mockResolvedValue(buildUpdatedRecord());

    service = new UpdateCategoriesService(
      getPermissionService,
      getCategoriesService,
      getShopsService,
      updateCategoriesRepository,
      sequelize as unknown as Sequelize,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("A/B. Supplied is_public: true", () => {
    it("S01: supplied is_public true and has category.update permission continues workflow", async () => {
      await service.updateCategory(USER_ID, CATEGORY_ID, { is_public: true, name: "N" });

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(USER_ID, "category.update");
      expect(updateCategoriesRepository.updateCategory).toHaveBeenCalled();
    });

    it("S02: supplied is_public true without category.update permission throws ForbiddenError", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      await expect(
        service.updateCategory(USER_ID, CATEGORY_ID, { is_public: true }),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("S03: permission check uses authenticated user ID and category.update", async () => {
      await service.updateCategory(USER_ID, CATEGORY_ID, { is_public: true });

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(USER_ID, "category.update");
    });

    it("S04: permission denied means Get One service is not called", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      await expect(
        service.updateCategory(USER_ID, CATEGORY_ID, { is_public: true }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(getCategoriesService.getOneCategory).not.toHaveBeenCalled();
    });

    it("S05: permission granted retrieves category using supplied ID", async () => {
      await service.updateCategory(USER_ID, CATEGORY_ID, { is_public: true }, transaction);

      expect(getCategoriesService.getOneCategory).toHaveBeenCalledWith(CATEGORY_ID, transaction);
    });

    it("S06: category exists continues to applicable update checks", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ shop: null, is_public: false }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { is_public: true });

      expect(updateCategoriesRepository.updateCategory).toHaveBeenCalled();
    });

    it("S07: Get One throws existing category-not-found error and it is propagated", async () => {
      const err = new CategoryNotFoundError();
      getCategoriesService.getOneCategory.mockRejectedValue(err);

      await expect(
        service.updateCategory(USER_ID, CATEGORY_ID, { is_public: true }),
      ).rejects.toBe(err);
    });

    it("S08: category retrieval fails with another error and is propagated according to conventions", async () => {
      const err = new Error("boom");
      getCategoriesService.getOneCategory.mockRejectedValue(err);

      await expect(
        service.updateCategory(USER_ID, CATEGORY_ID, { is_public: true }),
      ).rejects.toMatchObject({ name: "CategoryUpdateError", cause: err });
    });

    it("S09: category exists and has no shop_id, repository receives category ID and cleaned payload", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ shop: null }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { is_public: true, name: "N" }, transaction);

      expect(updateCategoriesRepository.updateCategory).toHaveBeenCalledWith(
        CATEGORY_ID,
        { isPublic: true, name: "N" },
        transaction,
      );
    });

    it("S31: is_public true, permission granted, existing category has shop_id throws ForbiddenError (403)", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ shop: { id: SHOP_ID, display_name: "S" }, is_public: false }),
      );

      await expect(
        service.updateCategory(USER_ID, CATEGORY_ID, { is_public: true }),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("S32: is_public true, permission granted, existing category has no shop_id continues update", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ shop: null, is_public: false }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { is_public: true });

      expect(updateCategoriesRepository.updateCategory).toHaveBeenCalledTimes(1);
    });

    it("S33: public update branch detects existing shop_id and does not call update repository", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ shop: { id: SHOP_ID, display_name: "S" } }),
      );

      await expect(
        service.updateCategory(USER_ID, CATEGORY_ID, { is_public: true }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(updateCategoriesRepository.updateCategory).not.toHaveBeenCalled();
    });
  });

  describe("C. Visibility omitted", () => {
    it("S10: is_public omitted retrieves existing category using Get One service", async () => {
      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" });

      expect(getCategoriesService.getOneCategory).toHaveBeenCalledWith(CATEGORY_ID, undefined);
    });

    it("S11: existing category is public and user has category.update permission continues update", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" });

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(USER_ID, "category.update");
      expect(updateCategoriesRepository.updateCategory).toHaveBeenCalled();
    });

    it("S12: existing category is public and user lacks category.update permission throws ForbiddenError", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));
      getPermissionService.getPermission.mockResolvedValue(false);

      await expect(service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" })).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("S13: existing category is public does not call Shops service", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" });

      expect(getShopsService.getShopsByIds).not.toHaveBeenCalled();
      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
    });

    it("S14: existing category is private and belongs to a shop owned by the user continues update", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );
      getShopsService.getShopsByIds.mockResolvedValue([buildShopModel({ id: SHOP_ID, ownerId: USER_ID })]);

      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" });

      expect(updateCategoriesRepository.updateCategory).toHaveBeenCalled();
    });

    it("S15: existing category is private and belongs to another user's shop throws ForbiddenError", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );
      getShopsService.getShopsByIds.mockResolvedValue([buildShopModel({ id: SHOP_ID, ownerId: OTHER_USER_ID })]);

      await expect(service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" })).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("S16: existing category is private and belongs to a shop calls Shops service with the category's shop_id", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );

      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" });

      expect(getShopsService.getShopsByIds).toHaveBeenCalledWith([SHOP_ID], undefined);
    });

    it("S17: existing category is private does not check category.update permission", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );

      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" });

      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
    });

    it("S18: existing category is private but its shop does not exist propagates existing ShopNotFoundError", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );
      getShopsService.getShopsByIds.mockResolvedValue([]);

      await expect(service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" })).rejects.toBeInstanceOf(ShopNotFoundError);
    });

    it("S19: Get One reports category does not exist propagates error before auth or update", async () => {
      const err = new CategoryNotFoundError();
      getCategoriesService.getOneCategory.mockRejectedValue(err);

      await expect(service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" })).rejects.toBe(err);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(getShopsService.getShopsByIds).not.toHaveBeenCalled();
      expect(updateCategoriesRepository.updateCategory).not.toHaveBeenCalled();
    });

    it("S20: ownership verification fails, repository update is not called", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );
      getShopsService.getShopsByIds.mockResolvedValue([buildShopModel({ ownerId: OTHER_USER_ID })]);

      await expect(service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" })).rejects.toBeInstanceOf(ForbiddenError);
      expect(updateCategoriesRepository.updateCategory).not.toHaveBeenCalled();
    });
  });

  describe("D. Payload processing", () => {
    it("S21: payload contains undefined properties are removed", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N", is_public: undefined } as any, transaction);

      expect(updateCategoriesRepository.updateCategory).toHaveBeenCalledWith(
        CATEGORY_ID,
        { name: "N" },
        transaction,
      );
    });

    it("S22: payload contains only valid supplied properties, repository receives cleaned payload", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" });

      expect(updateCategoriesRepository.updateCategory).toHaveBeenCalledWith(
        CATEGORY_ID,
        { name: "N" },
        expect.anything(),
      );
    });

    it("S23: payload contains no optional properties, no undefined values passed to repository", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));

      await service.updateCategory(USER_ID, CATEGORY_ID, {});

      const payload = updateCategoriesRepository.updateCategory.mock.calls[0][1] as any;
      expect(Object.values(payload).every((v) => v !== undefined)).toBe(true);
    });

    it("S24: is_public false explicitly supplied follows supplied-visibility branch (not omitted)", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { is_public: false });

      // supplied-visibility branch checks permission first
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(USER_ID, "category.update");
      // and should not take private-shop ownership path
      expect(getShopsService.getShopsByIds).not.toHaveBeenCalled();
    });

    it("S25: payload contains is_public true selects public-category authorization branch", async () => {
      await service.updateCategory(USER_ID, CATEGORY_ID, { is_public: true });

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(USER_ID, "category.update");
      // auth happens before getOne in supplied-visibility branch
      const permOrder = getPermissionService.getPermission.mock.invocationCallOrder[0];
      const getOneOrder = getCategoriesService.getOneCategory.mock.invocationCallOrder[0];
      expect(permOrder).toBeLessThan(getOneOrder);
    });
  });

  describe("E. Repository orchestration and response", () => {
    it("S26: update succeeds returns expected success data", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));
      updateCategoriesRepository.updateCategory.mockResolvedValue(
        buildUpdatedRecord({ name: "Updated", isPublic: true, shopId: null }),
      );

      const result = await service.updateCategory(USER_ID, CATEGORY_ID, { name: "Updated" });

      expect(result).toEqual({
        id: CATEGORY_ID,
        name: "Updated",
        is_public: true,
        shop_id: null,
        created_at: new Date("2026-01-01T00:00:00.000Z"),
        updated_at: new Date("2026-01-02T00:00:00.000Z"),
      });
    });

    it("S27: repository update fails is handled according to existing conventions", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));
      const err = new Error("db fail");
      updateCategoriesRepository.updateCategory.mockRejectedValue(err);

      await expect(service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" })).rejects.toMatchObject({
        code: "CATEGORY_UPDATE_FAILED",
        cause: err,
      });
    });

    it("S28: category retrieval fails, repository update is never called", async () => {
      getCategoriesService.getOneCategory.mockRejectedValue(new CategoryNotFoundError());

      await expect(service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" })).rejects.toBeInstanceOf(CategoryNotFoundError);
      expect(updateCategoriesRepository.updateCategory).not.toHaveBeenCalled();
    });

    it("S29: authorization fails, no category modification occurs", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      await expect(service.updateCategory(USER_ID, CATEGORY_ID, { is_public: true })).rejects.toBeInstanceOf(ForbiddenError);
      expect(updateCategoriesRepository.updateCategory).not.toHaveBeenCalled();
    });

    it("S30: multiple payload properties are supplied, all permitted properties passed to repository", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N", is_public: true }, transaction);

      expect(updateCategoriesRepository.updateCategory).toHaveBeenCalledWith(
        CATEGORY_ID,
        { name: "N", isPublic: true },
        transaction,
      );
    });
  });

  describe("F. Transaction handling", () => {
    it("S34: no transaction supplied - service creates and owns a transaction", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" });

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
    });

    it("S35: external transaction supplied - reuses exact supplied transaction", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" }, transaction);

      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(updateCategoriesRepository.updateCategory).toHaveBeenCalledWith(CATEGORY_ID, { name: "N" }, transaction);
    });

    it("S36: update succeeds with internally owned transaction - commits", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" });

      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("S37: update fails with internally owned transaction - rolls back", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));
      updateCategoriesRepository.updateCategory.mockRejectedValue(new Error("db"));

      await expect(service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" })).rejects.toBeTruthy();
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("S38: update succeeds with external transaction - does not commit external transaction", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" }, transaction);

      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("S39: update fails with external transaction - does not roll back external transaction", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));
      updateCategoriesRepository.updateCategory.mockRejectedValue(new Error("db"));

      await expect(service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" }, transaction)).rejects.toBeTruthy();
      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("S40: Get One service is called during update workflow receives exact transaction used by Update", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" }, transaction);

      expect(getCategoriesService.getOneCategory).toHaveBeenCalledWith(CATEGORY_ID, transaction);
    });

    it("S41: no external transaction supplied, Get One receives internally managed transaction", async () => {
      // supplied is_public branch: permission checked first, then tx created, then getOne called with tx
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { is_public: true });

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(getCategoriesService.getOneCategory).toHaveBeenCalledWith(CATEGORY_ID, transaction);
    });

    it("S42: external transaction supplied, Get One receives the exact external transaction", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" }, transaction);

      expect(getCategoriesService.getOneCategory).toHaveBeenCalledWith(CATEGORY_ID, transaction);
      expect(sequelize.transaction).not.toHaveBeenCalled();
    });

    it("internally managed transaction is created only after auth and ownership checks succeed (omitted-private branch)", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );
      getShopsService.getShopsByIds.mockResolvedValue([buildShopModel({ ownerId: USER_ID })]);

      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" });

      const shopOrder = getShopsService.getShopsByIds.mock.invocationCallOrder[0];
      const txOrder = (sequelize.transaction as jest.Mock).mock.invocationCallOrder[0];
      expect(shopOrder).toBeLessThan(txOrder);
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(updateCategoriesRepository.updateCategory).toHaveBeenCalledWith(CATEGORY_ID, { name: "N" }, transaction);
    });

    it("repository is not called more than once per successful update", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true, shop: null }));

      await service.updateCategory(USER_ID, CATEGORY_ID, { name: "N" });

      expect(updateCategoriesRepository.updateCategory).toHaveBeenCalledTimes(1);
    });
  });
});
