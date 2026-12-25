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
import { DeleteCategoriesRepository } from "../../../../../../src/domains/categories/repositories/deleteCategories.repository";
import { DeleteCategoriesService } from "../../../../../../src/domains/categories/services/deleteCategories.service";
import type { CategoryWithShop } from "../../../../../../src/domains/categories/response-schemas/getCategories.schema";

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

describe("DeleteCategoriesService", () => {
  let service: DeleteCategoriesService;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let getCategoriesService: jest.Mocked<GetCategoriesService>;
  let getShopsService: jest.Mocked<GetShopsService>;
  let deleteCategoriesRepository: jest.Mocked<DeleteCategoriesRepository>;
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

    deleteCategoriesRepository = {
      deleteCategory: jest.fn(),
    } as unknown as jest.Mocked<DeleteCategoriesRepository>;
    deleteCategoriesRepository.deleteCategory.mockResolvedValue(true);

    service = new DeleteCategoriesService(
      getPermissionService,
      getCategoriesService,
      getShopsService,
      deleteCategoriesRepository,
      sequelize as unknown as Sequelize,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("A. Category retrieval", () => {
    it("S01: calls Get One service with the supplied category ID", async () => {
      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(getCategoriesService.getOneCategory).toHaveBeenCalledWith(CATEGORY_ID, undefined);
    });

    it("S02: propagates existing category-not-found error from Get One", async () => {
      const err = new CategoryNotFoundError();
      getCategoriesService.getOneCategory.mockRejectedValue(err);

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toBe(err);
    });

    it("S03: propagates other Get One errors according to existing conventions", async () => {
      const err = new Error("boom");
      getCategoriesService.getOneCategory.mockRejectedValue(err);

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toBe(err);
    });

    it("S04: category retrieval fails means no authorization check or repository deletion occurs", async () => {
      getCategoriesService.getOneCategory.mockRejectedValue(new CategoryNotFoundError());

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toBeTruthy();
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(getShopsService.getShopsByIds).not.toHaveBeenCalled();
      expect(deleteCategoriesRepository.deleteCategory).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
    });
  });

  describe("B. Public category deletion", () => {
    it("S05: existing category is public checks category.delete permission", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: true }));

      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(USER_ID, "category.delete");
    });

    it("S06: user has category.delete permission continues deletion workflow", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);

      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(deleteCategoriesRepository.deleteCategory).toHaveBeenCalled();
    });

    it("S07: user lacks category.delete permission throws ForbiddenError (403)", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("S08: permission check uses authenticated user ID and category.delete", async () => {
      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(USER_ID, "category.delete");
    });

    it("S09: permission denied means delete repository is not called", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toBeInstanceOf(ForbiddenError);
      expect(deleteCategoriesRepository.deleteCategory).not.toHaveBeenCalled();
    });

    it("S10: permission granted calls Delete Category repository", async () => {
      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(deleteCategoriesRepository.deleteCategory).toHaveBeenCalledTimes(1);
    });

    it("S11: public category deleted successfully returns success flag", async () => {
      deleteCategoriesRepository.deleteCategory.mockResolvedValue(true);

      const result = await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(result).toBe(true);
    });

    it("S12: existing public category has a shop_id does not call Shops service and follows public permission branch", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: true, shop: { id: SHOP_ID, display_name: "S" } }),
      );

      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(USER_ID, "category.delete");
      expect(getShopsService.getShopsByIds).not.toHaveBeenCalled();
      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
    });
  });

  describe("C. Private independent category deletion", () => {
    it("S13: private category with no shop_id checks category.delete permission", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: false, shop: null }));

      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(USER_ID, "category.delete");
    });

    it("S14: user has category.delete permission continues deletion workflow", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: false, shop: null }));
      getPermissionService.getPermission.mockResolvedValue(true);

      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(deleteCategoriesRepository.deleteCategory).toHaveBeenCalled();
    });

    it("S15: user lacks category.delete permission throws ForbiddenError (403)", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: false, shop: null }));
      getPermissionService.getPermission.mockResolvedValue(false);

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("S16: permission check uses authenticated user ID and category.delete", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: false, shop: null }));

      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(USER_ID, "category.delete");
    });

    it("S17: permission denied means delete repository is not called", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: false, shop: null }));
      getPermissionService.getPermission.mockResolvedValue(false);

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toBeInstanceOf(ForbiddenError);
      expect(deleteCategoriesRepository.deleteCategory).not.toHaveBeenCalled();
    });

    it("S18: permission granted calls Delete Category repository", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: false, shop: null }));

      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(deleteCategoriesRepository.deleteCategory).toHaveBeenCalledTimes(1);
    });

    it("S19: private independent category deleted successfully returns success flag", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: false, shop: null }));

      const result = await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(result).toBe(true);
    });

    it("S20: private independent category does not call Shops service", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(buildCategory({ is_public: false, shop: null }));

      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(getShopsService.getShopsByIds).not.toHaveBeenCalled();
      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
    });
  });

  describe("D. Private shop category deletion", () => {
    it("S21: private category with shop_id calls Shops service using category's shop_id", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );

      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(getShopsService.getShopsByIds).toHaveBeenCalledWith([SHOP_ID], undefined);
    });

    it("S22: shop belongs to authenticated user continues deletion workflow", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );
      getShopsService.getShopsByIds.mockResolvedValue([buildShopModel({ ownerId: USER_ID })]);

      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(deleteCategoriesRepository.deleteCategory).toHaveBeenCalled();
    });

    it("S23: shop belongs to another user throws ForbiddenError (403)", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );
      getShopsService.getShopsByIds.mockResolvedValue([buildShopModel({ ownerId: OTHER_USER_ID })]);

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("S24: ownership verification compares shop.owner_id with authenticated user ID", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );
      getShopsService.getShopsByIds.mockResolvedValue([buildShopModel({ ownerId: OTHER_USER_ID })]);

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toBeInstanceOf(ForbiddenError);
      expect(getShopsService.getShopsByIds).toHaveBeenCalledWith([SHOP_ID], undefined);
    });

    it("S25: ownership verification fails means delete repository is not called", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );
      getShopsService.getShopsByIds.mockResolvedValue([buildShopModel({ ownerId: OTHER_USER_ID })]);

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toBeInstanceOf(ForbiddenError);
      expect(deleteCategoriesRepository.deleteCategory).not.toHaveBeenCalled();
    });

    it("S26: Shops service throws ShopNotFoundError and it propagates", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );
      const err = new ShopNotFoundError();
      getShopsService.getShopsByIds.mockRejectedValue(err);

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toBe(err);
    });

    it("S27: shop ownership verified successfully calls Delete Category repository", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );

      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(deleteCategoriesRepository.deleteCategory).toHaveBeenCalledWith(CATEGORY_ID, expect.anything());
    });

    it("S28: private shop category deleted successfully returns success flag", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );

      const result = await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(result).toBe(true);
    });

    it("S29: private shop category does not check category.delete permission", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );

      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
    });
  });

  describe("E. Repository orchestration and response", () => {
    it("S30: category deletion succeeds returns expected success flag", async () => {
      deleteCategoriesRepository.deleteCategory.mockResolvedValue(true);

      const result = await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(result).toBe(true);
    });

    it("S31: delete repository fails is handled according to existing conventions", async () => {
      const err = new Error("db fail");
      deleteCategoriesRepository.deleteCategory.mockRejectedValue(err);

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toMatchObject({
        code: "CATEGORY_DELETION_FAILED",
        cause: err,
      });
    });

    it("S32: authorization fails means no category modification occurs", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toBeInstanceOf(ForbiddenError);
      expect(deleteCategoriesRepository.deleteCategory).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
    });

    it("S33: shop ownership verification fails means no category modification occurs", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );
      getShopsService.getShopsByIds.mockResolvedValue([buildShopModel({ ownerId: OTHER_USER_ID })]);

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toBeInstanceOf(ForbiddenError);
      expect(deleteCategoriesRepository.deleteCategory).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
    });

    it("S34: deletion succeeds calls delete repository exactly once", async () => {
      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(deleteCategoriesRepository.deleteCategory).toHaveBeenCalledTimes(1);
    });

    it("S35: delete repository receives the correct category ID", async () => {
      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(deleteCategoriesRepository.deleteCategory).toHaveBeenCalledWith(CATEGORY_ID, expect.anything());
    });
  });

  describe("F. Transaction handling", () => {
    it("S36: no transaction supplied creates and owns a transaction after authorization succeeds", async () => {
      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      const permOrder = getPermissionService.getPermission.mock.invocationCallOrder[0];
      const txOrder = (sequelize.transaction as jest.Mock).mock.invocationCallOrder[0];
      expect(permOrder).toBeLessThan(txOrder);
    });

    it("S37: external transaction supplied reuses the exact supplied transaction", async () => {
      await service.deleteCategory(USER_ID, CATEGORY_ID, transaction);

      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(deleteCategoriesRepository.deleteCategory).toHaveBeenCalledWith(CATEGORY_ID, transaction);
    });

    it("S38: deletion succeeds with internally owned transaction commits the transaction", async () => {
      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("S39: deletion fails with internally owned transaction rolls back the transaction", async () => {
      deleteCategoriesRepository.deleteCategory.mockRejectedValue(new Error("db"));

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toBeTruthy();
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("S40: deletion succeeds with external transaction does not commit external transaction", async () => {
      await service.deleteCategory(USER_ID, CATEGORY_ID, transaction);

      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("S41: deletion fails with external transaction does not roll back external transaction", async () => {
      deleteCategoriesRepository.deleteCategory.mockRejectedValue(new Error("db"));

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID, transaction)).rejects.toBeTruthy();
      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("S42: Get One called without external transaction receives undefined and no owned tx created yet", async () => {
      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(getCategoriesService.getOneCategory).toHaveBeenCalledWith(CATEGORY_ID, undefined);
      const getOneOrder = getCategoriesService.getOneCategory.mock.invocationCallOrder[0];
      const txOrder = (sequelize.transaction as jest.Mock).mock.invocationCallOrder[0];
      expect(getOneOrder).toBeLessThan(txOrder);
    });

    it("S43: Get One called with external transaction receives exact supplied transaction", async () => {
      await service.deleteCategory(USER_ID, CATEGORY_ID, transaction);

      expect(getCategoriesService.getOneCategory).toHaveBeenCalledWith(CATEGORY_ID, transaction);
    });

    it("S44: delete repository receives exact transaction used by Delete service", async () => {
      await service.deleteCategory(USER_ID, CATEGORY_ID);

      expect(deleteCategoriesRepository.deleteCategory).toHaveBeenCalledWith(CATEGORY_ID, transaction);
    });

    it("S45: authorization fails means no internally owned transaction is created", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toBeInstanceOf(ForbiddenError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
    });

    it("S46: shop ownership verification fails means no internally owned transaction is created", async () => {
      getCategoriesService.getOneCategory.mockResolvedValue(
        buildCategory({ is_public: false, shop: { id: SHOP_ID, display_name: "S" } }),
      );
      getShopsService.getShopsByIds.mockResolvedValue([buildShopModel({ ownerId: OTHER_USER_ID })]);

      await expect(service.deleteCategory(USER_ID, CATEGORY_ID)).rejects.toBeInstanceOf(ForbiddenError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
});
  });
});
