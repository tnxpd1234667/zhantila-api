import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import { GetPermissionService } from "../../../../../cross-cutting/authorization/service/getPermission.service";
import {
  ForbiddenError,
  UnauthorizedError,
  UserNotFoundError,
} from "../../../errors/user.errors";
import { GetUsersRepository } from "../../../repositories/getUsers.repository";
import { GetUsersService } from "../../../services/getUsers.service";
import type {
  GetAllUsersParams,
  UserWithRoleIds,
} from "../../../types/getUsers.type";
import { Transaction } from "sequelize";

const ACTOR_USER_ID = "10000000-0000-4000-8000-000000000001";
const TARGET_USER_ID = "10000000-0000-4000-8000-000000000003";
const USER_NOT_FOUND_MESSAGE =
  "No Zhantila account was found for this identity. Please register.";
const FORBIDDEN_MESSAGE =
  "You do not have permission to perform this action.";

function buildUser(
  overrides: Partial<UserWithRoleIds> = {},
): UserWithRoleIds {
  return {
    id: TARGET_USER_ID,
    keycloakSubject: "test-keycloak-subject",
    email: "johndoe@gmail.com",
    displayName: "John Doe",
    refCode: "ABCDEFGHJK",
    locationId: "10000000-0000-4000-8000-000000000002",
    deletedAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-02T00:00:00.000Z"),
    userRoleIds: ["10000000-0000-4000-8000-000000000010"],
    ...overrides,
  } as unknown as UserWithRoleIds;
}

function buildGetAllParams(
  overrides: Partial<GetAllUsersParams> = {},
): GetAllUsersParams {
  return {
    page: 1,
    limit: 10,
    order: "desc",
    getDeletedUsers: false,
    ...overrides,
  };
}

describe("GetUsersService", () => {
  let getUsersService: GetUsersService;
  let mockTransaction: jest.Mocked<Transaction>;
  let getUsersRepository: jest.Mocked<GetUsersRepository>;
  let getPermissionService: jest.Mocked<GetPermissionService>;

  beforeEach(() => {
    mockTransaction = {
      commit: jest.fn(),
      rollback: jest.fn(),
    } as unknown as jest.Mocked<Transaction>;

    getUsersRepository = {
      getOneUser: jest.fn(),
      getAllUsers: jest.fn(),
    } as unknown as jest.Mocked<GetUsersRepository>;

    getPermissionService = {
      getPermission: jest.fn(),
      checkRoleHierarchy: jest.fn(),
    } as unknown as jest.Mocked<GetPermissionService>;

    getUsersService = new GetUsersService(
      getUsersRepository,
      getPermissionService,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("getOneUser", () => {
    it("throws UnauthorizedError when the authenticated user id is missing", async () => {
      const promise = getUsersService.getOneUser("", TARGET_USER_ID, false, false);

      await expect(promise).rejects.toBeInstanceOf(UnauthorizedError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(getUsersRepository.getOneUser).not.toHaveBeenCalled();
    });

    it("checks the actor permission and loads the requested user", async () => {
      const user = buildUser();
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersRepository.getOneUser.mockResolvedValue(user);

      const result = await getUsersService.getOneUser(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        false,
        false,
      );

      expect(result).toBe(user);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        "user.read_one",
      );
      expect(getUsersRepository.getOneUser).toHaveBeenCalledWith(
        TARGET_USER_ID,
        false,
        undefined
      );
    });

    it("throws ForbiddenError when reading another user without user.read_one", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = getUsersService.getOneUser(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        false,
        false,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      await expect(promise).rejects.toThrow(FORBIDDEN_MESSAGE);

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        "user.read_one",
      );
      expect(getUsersRepository.getOneUser).not.toHaveBeenCalled();
    });

    it("throws ForbiddenError when reading the authenticated user without user.read_self", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = getUsersService.getOneUser(
        ACTOR_USER_ID,
        ACTOR_USER_ID,
        false,
        true,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      await expect(promise).rejects.toThrow(FORBIDDEN_MESSAGE);

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        "user.read_self",
      );
      expect(getUsersRepository.getOneUser).not.toHaveBeenCalled();
    });

    it("throws UserNotFoundError when the repository returns null", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersRepository.getOneUser.mockResolvedValue(null);

      const promise = getUsersService.getOneUser(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        false,
        false,
      );

      await expect(promise).rejects.toBeInstanceOf(UserNotFoundError);
      await expect(promise).rejects.toThrow(USER_NOT_FOUND_MESSAGE);

      expect(getUsersRepository.getOneUser).toHaveBeenCalledWith(
        TARGET_USER_ID,
        false,
        undefined
      );
    });

    it("returns the user and passes the deleted-user flag to the repository", async () => {
      const user = buildUser();
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersRepository.getOneUser.mockResolvedValue(user);

      const result = await getUsersService.getOneUser(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        true,
        false,
      );

      expect(result).toBe(user);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        "user.read_one",
      );
      expect(getUsersRepository.getOneUser).toHaveBeenCalledWith(
        TARGET_USER_ID,
        true,
        undefined
      );
    });

     it("returns the user and uses the provided transaction", async () => {
      const user = buildUser();
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersRepository.getOneUser.mockResolvedValue(user);

      const result = await getUsersService.getOneUser(
        ACTOR_USER_ID,
        TARGET_USER_ID,
        false,
        false,
        mockTransaction
      );

      expect(result).toBe(user);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        "user.read_one",
      );
      expect(getUsersRepository.getOneUser).toHaveBeenCalledWith(
        TARGET_USER_ID,
        false,
        mockTransaction,
      );
    });

    it("uses user.read_self and returns the authenticated user when authorized", async () => {
      const user = buildUser({ id: ACTOR_USER_ID });
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersRepository.getOneUser.mockResolvedValue(user);

      const result = await getUsersService.getOneUser(
        ACTOR_USER_ID,
        ACTOR_USER_ID,
        false,
        true,
      );

      expect(result).toBe(user);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        "user.read_self",
      );
      expect(getUsersRepository.getOneUser).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        false,
        undefined
      );
    });
  });

  describe("getAllUsers", () => {
    it("throws UnauthorizedError when the authenticated user id is missing", async () => {
      const params = buildGetAllParams();

      const promise = getUsersService.getAllUsers("", params);

      await expect(promise).rejects.toBeInstanceOf(UnauthorizedError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(getUsersRepository.getAllUsers).not.toHaveBeenCalled();
    });

    it("throws ForbiddenError when the actor lacks user.read_all", async () => {
      const params = buildGetAllParams();
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = getUsersService.getAllUsers(ACTOR_USER_ID, params);

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      await expect(promise).rejects.toThrow(FORBIDDEN_MESSAGE);

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        "user.read_all",
      );
      expect(getUsersRepository.getAllUsers).not.toHaveBeenCalled();
    });

    it("passes pagination and filter parameters to the repository after authorization", async () => {
      const params = buildGetAllParams({
        page: 2,
        limit: 25,
        search: "john",
        order: "asc",
        location_id: "10000000-0000-4000-8000-000000000002",
        getDeletedUsers: true,
      });
      const response = {
        data: [buildUser()],
        meta: { page: 2, limit: 25, total: 1 },
      };
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersRepository.getAllUsers.mockResolvedValue(response);

      const result = await getUsersService.getAllUsers(
        ACTOR_USER_ID,
        params,
      );

      expect(result).toBe(response);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        ACTOR_USER_ID,
        "user.read_all",
      );
      expect(getUsersRepository.getAllUsers).toHaveBeenCalledWith(
        params,
        undefined
      );
    });

    it("returns the expected paginated result", async () => {
      const params = buildGetAllParams();
      const response = {
        data: [buildUser()],
        meta: { page: 1, limit: 10, total: 1 },
      };
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersRepository.getAllUsers.mockResolvedValue(response);

      const result = await getUsersService.getAllUsers(
        ACTOR_USER_ID,
        params,
      );

      expect(result).toEqual(response);
    });

    it("returns the expected paginated result using the transaction provided", async () => {
      const params = buildGetAllParams();
      const response = {
        data: [buildUser()],
        meta: { page: 1, limit: 10, total: 1 },
      };
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersRepository.getAllUsers.mockResolvedValue(response);

      const result = await getUsersService.getAllUsers(
        ACTOR_USER_ID,
        params,
        mockTransaction
      );

      expect(result).toEqual(response);
      expect(getUsersRepository.getAllUsers).toHaveBeenCalledWith(
        params,
        mockTransaction
      )
    });

    it("returns an empty paginated result when no users match", async () => {
      const params = buildGetAllParams({ search: "missing-user" });
      const response = {
        data: [],
        meta: { page: 1, limit: 10, total: 0 },
      };
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersRepository.getAllUsers.mockResolvedValue(response);

      const result = await getUsersService.getAllUsers(
        ACTOR_USER_ID,
        params,
      );

      expect(result).toEqual(response);
      expect(result.data).toHaveLength(0);
      expect(result.meta.total).toBe(0);
    });
  });
});
