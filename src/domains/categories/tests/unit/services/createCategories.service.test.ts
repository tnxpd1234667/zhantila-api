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
import {
  ForbiddenError,
  UnauthorizedError,
} from "../../../../../../src/domains/users/errors/user.errors";
import {
  CategoryCreationError,
  InvalidCategoryVisibilityError,
} from "../../../../../../src/domains/categories/errors/category.errors";
import { CreateCategoriesRepository } from "../../../../../../src/domains/categories/repositories/createCategories.repository";
import type { CreateCategory } from "../../../../../../src/domains/categories/request-schemas/createCategories.schema";
import type { CreateCategoryData } from "../../../../../../src/domains/categories/response-schemas/createCategories.schema";
import { CreateCategoriesService } from "../../../../../../src/domains/categories/services/createCategories.service";
import type { GetShopsService } from "../../../../../../src/domains/shops/services/getShops.service";
import type { GetOneShopResponse } from "../../../../../../src/domains/shops/response-schemas/getShops.schema";
import { ShopNotFoundError } from "../../../../../../src/domains/shops/errors/shop.errors";
import type { CategoryRecord } from "../../../../../../src/domains/categories/types/createCategories.type";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const OTHER_USER_ID = "10000000-0000-4000-8000-000000000002";
const SHOP_ID = "40000000-0000-4000-8000-000000000001";
const CATEGORY_ID = "30000000-0000-4000-8000-000000000001";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function buildPayload(
  overrides: Partial<CreateCategory> = {},
): CreateCategory {
  return {
    name: "Electronics",
    is_public: false,
    ...overrides,
  };
}

function buildShop(
  overrides: Partial<GetOneShopResponse> = {},
): GetOneShopResponse {
  return {
    id: SHOP_ID,
    display_name: "Test Shop",
    status: "unverified",
    is_closed: false,
    owner_id: USER_ID,
    created_at: new Date("2026-01-01T00:00:00.000Z"),
    updated_at: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

function buildRecord(
  overrides: Partial<CategoryRecord> = {},
): CategoryRecord {
  return {
    id: CATEGORY_ID,
    name: "Electronics",
    isPublic: false,
    shopId: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

describe("CreateCategoriesService", () => {
  let createCategoriesService: CreateCategoriesService;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let getShopsService: jest.Mocked<GetShopsService>;
  let createCategoriesRepository: jest.Mocked<CreateCategoriesRepository>;
  let sequelize: {
    transaction: jest.MockedFunction<() => Promise<Transaction>>;
  };
  let transaction: Transaction;
  let commitMock: jest.MockedFunction<() => Promise<void>>;
  let rollbackMock: jest.MockedFunction<() => Promise<void>>;

  beforeEach(() => {
    commitMock = jest.fn<() => Promise<void>>();
    commitMock.mockResolvedValue(undefined);

    rollbackMock = jest.fn<() => Promise<void>>();
    rollbackMock.mockResolvedValue(undefined);

    transaction = {
      commit: commitMock,
      rollback: rollbackMock,
    } as unknown as Transaction;

    const transactionMock = jest.fn<() => Promise<Transaction>>();
    transactionMock.mockResolvedValue(transaction);
    sequelize = { transaction: transactionMock };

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

    createCategoriesRepository = {
      createCategory: jest.fn(),
      getOneCategory: jest.fn(),
    } as unknown as jest.Mocked<CreateCategoriesRepository>;
    createCategoriesRepository.createCategory.mockResolvedValue(
      buildRecord(),
    );
    createCategoriesRepository.getOneCategory.mockResolvedValue(
      buildRecord(),
    );

    createCategoriesService = new CreateCategoriesService(
      getPermissionService,
      getShopsService,
      createCategoriesRepository,
      sequelize as unknown as Sequelize,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("authorization and business rules", () => {
    it("S01: creates a public independent category when category.create is granted", async () => {
      await createCategoriesService.createCategory(
        USER_ID,
        buildPayload({ is_public: true }),
      );

      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "category.create",
      );
      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
      expect(createCategoriesRepository.createCategory).toHaveBeenCalledTimes(
        1,
      );
    });

    it("S02: rejects a public independent category without category.create", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = createCategoriesService.createCategory(
        USER_ID,
        buildPayload({ is_public: true }),
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(createCategoriesRepository.createCategory).not.toHaveBeenCalled();
    });

    it("S03: creates a private independent category without category.create", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      await createCategoriesService.createCategory(
        USER_ID,
        buildPayload({ is_public: false }),
      );

      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(createCategoriesRepository.createCategory).toHaveBeenCalledTimes(
        1,
      );
    });

    it("S04: creates a private independent category when category.create is granted", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);

      await createCategoriesService.createCategory(
        USER_ID,
        buildPayload({ is_public: false }),
      );

      expect(createCategoriesRepository.createCategory).toHaveBeenCalledTimes(
        1,
      );
    });

    it("S05: defaults omitted is_public to false for an independent category", async () => {
      const payload = { name: "Electronics" } as CreateCategory;

      await createCategoriesService.createCategory(USER_ID, payload);

      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(
        createCategoriesRepository.createCategory.mock.calls[0][0],
      ).toMatchObject({ isPublic: false, shopId: null });
    });

    it("S06: creates a private shop category when the user owns the shop", async () => {
      await createCategoriesService.createCategory(
        USER_ID,
        buildPayload({ shop_id: SHOP_ID, is_public: false }),
      );

      expect(getShopsService.getOneShop).toHaveBeenCalledWith(
        USER_ID,
        SHOP_ID,
      );
      expect(getPermissionService.getPermission).not.toHaveBeenCalledWith(
        USER_ID,
        "category.create",
      );
      expect(
        createCategoriesRepository.createCategory.mock.calls[0][0],
      ).toMatchObject({ shopId: SHOP_ID, isPublic: false });
    });

    it("S07: rejects a private shop category when the user does not own the shop", async () => {
      getShopsService.getOneShop.mockResolvedValue(
        buildShop({ owner_id: OTHER_USER_ID }),
      );

      const promise = createCategoriesService.createCategory(
        USER_ID,
        buildPayload({ shop_id: SHOP_ID, is_public: false }),
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(createCategoriesRepository.createCategory).not.toHaveBeenCalled();
    });

    it("S08: propagates the existing shop-not-found error", async () => {
      const shopNotFoundError = new ShopNotFoundError();
      getShopsService.getOneShop.mockRejectedValue(shopNotFoundError);

      const promise = createCategoriesService.createCategory(
        USER_ID,
        buildPayload({ shop_id: SHOP_ID, is_public: false }),
      );

      await expect(promise).rejects.toBe(shopNotFoundError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(createCategoriesRepository.createCategory).not.toHaveBeenCalled();
    });

    it("S09: rejects a public category associated with a shop with a 400 error", async () => {
      const promise = createCategoriesService.createCategory(
        USER_ID,
        buildPayload({ shop_id: SHOP_ID, is_public: true }),
      );

      await expect(promise).rejects.toBeInstanceOf(
        InvalidCategoryVisibilityError,
      );
      await expect(promise).rejects.toMatchObject({ statusCode: 400 });
      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(createCategoriesRepository.createCategory).not.toHaveBeenCalled();
    });

    it("S10: defaults omitted is_public to false for a shop category and verifies ownership", async () => {
      const payload = { name: "Shop Category", shop_id: SHOP_ID } as CreateCategory;

      await createCategoriesService.createCategory(USER_ID, payload);

      expect(getShopsService.getOneShop).toHaveBeenCalledWith(
        USER_ID,
        SHOP_ID,
      );
      expect(
        createCategoriesRepository.createCategory.mock.calls[0][0],
      ).toMatchObject({ isPublic: false, shopId: SHOP_ID });
    });

    it("rejects a missing user id before any checks", async () => {
      const promise = createCategoriesService.createCategory(
        "",
        buildPayload(),
      );

      await expect(promise).rejects.toBeInstanceOf(UnauthorizedError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(getShopsService.getOneShop).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
    });

    it("performs shop ownership checks before opening an owned transaction", async () => {
      await createCategoriesService.createCategory(
        USER_ID,
        buildPayload({ shop_id: SHOP_ID, is_public: false }),
      );

      const shopCallOrder =
        getShopsService.getOneShop.mock.invocationCallOrder[0];
      const transactionCallOrder = sequelize.transaction.mock
        .invocationCallOrder[0];

      expect(shopCallOrder).toBeLessThan(transactionCallOrder);
    });
  });

  describe("category creation and persistence orchestration", () => {
    it("S11: generates a UUID for the created category", async () => {
      await createCategoriesService.createCategory(
        USER_ID,
        buildPayload(),
      );

      const params =
        createCategoriesRepository.createCategory.mock.calls[0][0];
      expect(params.id).toMatch(UUID_PATTERN);
    });

    it("S12: assigns created_at and updated_at timestamps", async () => {
      await createCategoriesService.createCategory(
        USER_ID,
        buildPayload(),
      );

      const params =
        createCategoriesRepository.createCategory.mock.calls[0][0];
      expect(params.createdAt).toBeInstanceOf(Date);
      expect(params.updatedAt).toBeInstanceOf(Date);
      expect(params.updatedAt).toBe(params.createdAt);
    });

    it("S13: passes the expected category attributes to the repository", async () => {
      await createCategoriesService.createCategory(
        USER_ID,
        buildPayload({ name: "Fashion", shop_id: SHOP_ID, is_public: false }),
      );

      expect(createCategoriesRepository.createCategory).toHaveBeenCalledTimes(
        1,
      );
      expect(createCategoriesRepository.createCategory).toHaveBeenCalledWith(
        expect.objectContaining({
          id: expect.stringMatching(UUID_PATTERN),
          name: "Fashion",
          isPublic: false,
          shopId: SHOP_ID,
          createdBy: USER_ID,
          createdAt: expect.any(Date),
          updatedAt: expect.any(Date),
        }),
        transaction,
      );
    });

    it("S14: retrieves the created record after creation", async () => {
      await createCategoriesService.createCategory(
        USER_ID,
        buildPayload(),
      );

      const createParams =
        createCategoriesRepository.createCategory.mock.calls[0][0];
      expect(
        createCategoriesRepository.getOneCategory,
      ).toHaveBeenCalledTimes(1);
      expect(createCategoriesRepository.getOneCategory).toHaveBeenCalledWith(
        createParams.id,
        transaction,
      );
      expect(
        createCategoriesRepository.createCategory.mock.invocationCallOrder[0],
      ).toBeLessThan(
        createCategoriesRepository.getOneCategory.mock.invocationCallOrder[0],
      );
    });

    it("S15: returns the selected category fields from the retrieved record", async () => {
      const createdAt = new Date("2026-02-01T10:00:00.000Z");
      const updatedAt = new Date("2026-02-01T11:00:00.000Z");
      const record = {
        ...buildRecord({
          name: "Home",
          isPublic: true,
          shopId: null,
          createdAt,
          updatedAt,
        }),
        deletedAt: createdAt,
        createdBy: USER_ID,
      } as CategoryRecord;
      createCategoriesRepository.getOneCategory.mockResolvedValue(record);

      const result = await createCategoriesService.createCategory(
        USER_ID,
        buildPayload({ name: "Home", is_public: true }),
      );

      expect(result).toEqual({
        id: CATEGORY_ID,
        name: "Home",
        is_public: true,
        shop_id: null,
        created_at: createdAt,
        updated_at: updatedAt,
      });
      expect(result).not.toHaveProperty("deleted_at");
      expect(result).not.toHaveProperty("created_by");
    });

    it("S16: returns the created category data", async () => {
      const expected: CreateCategoryData = {
        id: CATEGORY_ID,
        name: "Electronics",
        is_public: false,
        shop_id: null,
        created_at: new Date("2026-01-01T00:00:00.000Z"),
        updated_at: new Date("2026-01-01T00:00:00.000Z"),
      };
      createCategoriesRepository.getOneCategory.mockResolvedValue(
        buildRecord(),
      );

      const result = await createCategoriesService.createCategory(
        USER_ID,
        buildPayload(),
      );

      expect(result).toEqual(expected);
    });

    it("S17: wraps repository creation failures in CategoryCreationError preserving the cause", async () => {
      const databaseError = new Error("insert failed");
      createCategoriesRepository.createCategory.mockRejectedValue(
        databaseError,
      );

      const promise = createCategoriesService.createCategory(
        USER_ID,
        buildPayload(),
      );

      await expect(promise).rejects.toBeInstanceOf(CategoryCreationError);
      await expect(promise).rejects.toMatchObject({
        code: "CATEGORY_CREATION_FAILED",
        cause: databaseError,
      });
      expect(
        createCategoriesRepository.getOneCategory,
      ).not.toHaveBeenCalled();
      expect(commitMock).not.toHaveBeenCalled();
    });
  });

  describe("transactions", () => {
    it("T01: starts a transaction when none is supplied", async () => {
      await createCategoriesService.createCategory(
        USER_ID,
        buildPayload(),
      );

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
    });

    it("T02: commits the owned transaction on success", async () => {
      await createCategoriesService.createCategory(
        USER_ID,
        buildPayload(),
      );

      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("T03: does not start a transaction when authorization or ownership fails", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const authorizationPromise = createCategoriesService.createCategory(
        USER_ID,
        buildPayload({ is_public: true }),
      );
      await expect(authorizationPromise).rejects.toBeInstanceOf(ForbiddenError);

      getShopsService.getOneShop.mockResolvedValue(
        buildShop({ owner_id: OTHER_USER_ID }),
      );
      const ownershipPromise = createCategoriesService.createCategory(
        USER_ID,
        buildPayload({ shop_id: SHOP_ID, is_public: false }),
      );
      await expect(ownershipPromise).rejects.toBeInstanceOf(ForbiddenError);

      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("T04: rolls back the owned transaction when repository creation fails", async () => {
      createCategoriesRepository.createCategory.mockRejectedValue(
        new Error("insert failed"),
      );

      const promise = createCategoriesService.createCategory(
        USER_ID,
        buildPayload(),
      );

      await expect(promise).rejects.toBeInstanceOf(CategoryCreationError);
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("T05: rolls back the owned transaction when retrieving the created category fails", async () => {
      const readError = new Error("select failed");
      createCategoriesRepository.getOneCategory.mockRejectedValue(readError);

      const promise = createCategoriesService.createCategory(
        USER_ID,
        buildPayload(),
      );

      await expect(promise).rejects.toBeInstanceOf(CategoryCreationError);
      await expect(promise).rejects.toMatchObject({ cause: readError });
      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("T06: rolls back the owned transaction on any failure after transaction creation", async () => {
      const commitError = new Error("commit failed");
      commitMock.mockRejectedValue(commitError);

      const promise = createCategoriesService.createCategory(
        USER_ID,
        buildPayload(),
      );

      await expect(promise).rejects.toBeInstanceOf(CategoryCreationError);
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(rollbackMock).toHaveBeenCalledTimes(1);
    });

    it("T07: passes the owned transaction to both repository operations", async () => {
      await createCategoriesService.createCategory(
        USER_ID,
        buildPayload(),
      );

      expect(createCategoriesRepository.createCategory).toHaveBeenCalledWith(
        expect.any(Object),
        transaction,
      );
      expect(createCategoriesRepository.getOneCategory).toHaveBeenCalledWith(
        expect.any(String),
        transaction,
      );
    });

    it("T08/T09/T11: reuses an external transaction without committing or rolling it back", async () => {
      const externalCommit = jest.fn<() => Promise<void>>();
      externalCommit.mockResolvedValue(undefined);
      const externalRollback = jest.fn<() => Promise<void>>();
      externalRollback.mockResolvedValue(undefined);
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;

      await createCategoriesService.createCategory(
        USER_ID,
        buildPayload(),
        externalTransaction,
      );

      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
      expect(createCategoriesRepository.createCategory).toHaveBeenCalledWith(
        expect.any(Object),
        externalTransaction,
      );
      expect(createCategoriesRepository.getOneCategory).toHaveBeenCalledWith(
        expect.any(String),
        externalTransaction,
      );
    });

    it("T10: does not roll back an external transaction on failure", async () => {
      const externalCommit = jest.fn<() => Promise<void>>();
      const externalRollback = jest.fn<() => Promise<void>>();
      const externalTransaction = {
        commit: externalCommit,
        rollback: externalRollback,
      } as unknown as Transaction;
      createCategoriesRepository.createCategory.mockRejectedValue(
        new Error("insert failed"),
      );

      const promise = createCategoriesService.createCategory(
        USER_ID,
        buildPayload(),
        externalTransaction,
      );

      await expect(promise).rejects.toBeInstanceOf(CategoryCreationError);
      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(externalCommit).not.toHaveBeenCalled();
      expect(externalRollback).not.toHaveBeenCalled();
    });
  });
});
