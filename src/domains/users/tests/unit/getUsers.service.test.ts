import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import { GetPermissionService } from "../../../../cross-cutting/authorization/service/getPermission.service";
import type { Users } from "../../../../Infrastructure/postgres-sequelize/models";
import { ForbiddenError, UserNotFoundError } from "../../errors/user.errors";
import { GetUsersRepository } from "../../repositories/getUsers.repository";
import { GetUsersService } from "../../services/getUsers.service";
import type { GetAllUsersParams } from "../../types/getUsers.type";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const USER_NOT_FOUND_MESSAGE =
  "No Zhantila account was found for this identity. Please register.";
const FORBIDDEN_MESSAGE =
  "You do not have permission to perform this action.";

function buildUser(overrides: Partial<Users> = {}): Users {
  return {
    id: USER_ID,
    keycloakSubject: "test-keycloak-subject",
    email: "johndoe@gmail.com",
    displayName: "John Doe",
    refCode: "ABCDEFGHJK",
    locationId: "10000000-0000-4000-8000-000000000002",
    deletedAt: null,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    updatedAt: new Date("2026-01-02T00:00:00.000Z"),
    ...overrides,
  } as unknown as Users;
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
  let getUsersRepository: jest.Mocked<GetUsersRepository>;
  let getPermissionService: jest.Mocked<GetPermissionService>;

  beforeEach(() => {
    getUsersRepository = {
      getOneUser: jest.fn(),
      getAllUsers: jest.fn(),
    } as unknown as jest.Mocked<GetUsersRepository>;

    getPermissionService = {
      getPermission: jest.fn(),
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
    it("throws ForbiddenError when reading another user without user.read_one", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = getUsersService.getOneUser(USER_ID, false, false);

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      await expect(promise).rejects.toThrow(FORBIDDEN_MESSAGE);

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "user.read_one",
      );
      expect(getUsersRepository.getOneUser).not.toHaveBeenCalled();
    });

    it("throws ForbiddenError when reading the authenticated user without user.read_self", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = getUsersService.getOneUser(USER_ID, false, true);

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      await expect(promise).rejects.toThrow(FORBIDDEN_MESSAGE);

      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "user.read_self",
      );
      expect(getUsersRepository.getOneUser).not.toHaveBeenCalled();
    });

    it("throws UserNotFoundError when the repository returns null", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersRepository.getOneUser.mockResolvedValue(null);

      const promise = getUsersService.getOneUser(USER_ID, false, false);

      await expect(promise).rejects.toBeInstanceOf(UserNotFoundError);
      await expect(promise).rejects.toThrow(USER_NOT_FOUND_MESSAGE);

      expect(getUsersRepository.getOneUser).toHaveBeenCalledWith(
        USER_ID,
        false,
      );
    });

    it("returns the user and passes the deleted-user flag to the repository", async () => {
      const user = buildUser();
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersRepository.getOneUser.mockResolvedValue(user);

      const result = await getUsersService.getOneUser(USER_ID, true, false);

      expect(result).toBe(user);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "user.read_one",
      );
      expect(getUsersRepository.getOneUser).toHaveBeenCalledWith(
        USER_ID,
        true,
      );
    });

    it("uses user.read_self and returns the authenticated user when authorized", async () => {
      const user = buildUser();
      getPermissionService.getPermission.mockResolvedValue(true);
      getUsersRepository.getOneUser.mockResolvedValue(user);

      const result = await getUsersService.getOneUser(USER_ID, false, true);

      expect(result).toBe(user);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "user.read_self",
      );
      expect(getUsersRepository.getOneUser).toHaveBeenCalledWith(
        USER_ID,
        false,
      );
    });
  });

  describe("getAllUsers", () => {
    it("passes pagination and filter parameters to the repository", async () => {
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
      getUsersRepository.getAllUsers.mockResolvedValue(response);

      const result = await getUsersService.getAllUsers(params);

      expect(result).toBe(response);
      expect(getUsersRepository.getAllUsers).toHaveBeenCalledWith(params);
    });

    it("returns the expected paginated result", async () => {
      const params = buildGetAllParams();
      const response = {
        data: [buildUser()],
        meta: { page: 1, limit: 10, total: 1 },
      };
      getUsersRepository.getAllUsers.mockResolvedValue(response);

      const result = await getUsersService.getAllUsers(params);

      expect(result).toEqual(response);
    });

    it("returns an empty paginated result when no users match", async () => {
      const params = buildGetAllParams({ search: "missing-user" });
      const response = {
        data: [],
        meta: { page: 1, limit: 10, total: 0 },
      };
      getUsersRepository.getAllUsers.mockResolvedValue(response);

      const result = await getUsersService.getAllUsers(params);

      expect(result).toEqual(response);
      expect(result.data).toHaveLength(0);
      expect(result.meta.total).toBe(0);
    });
  });
});
