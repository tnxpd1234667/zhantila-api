import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Sequelize } from "sequelize-typescript";
import { RoleNotFoundError } from "../../../../../cross-cutting/authorization/errors/authorization.errors";
import {
  PlatformRoles,
  PlatformUserRoles,
} from "../../../../../Infrastructure/postgres-sequelize/models";
import { UserRoleAssignmentNotFoundError } from "../../../errors/user.errors";
import { UserRepositoryImpl } from "../../../repositories/user.repository.impl";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const ROLE_ID = "20000000-0000-4000-8000-000000000001";
const USER_ROLE_ID = "30000000-0000-4000-8000-000000000001";

describe("UserRepositoryImpl role lookups", () => {
  let userRepository: UserRepositoryImpl;

  beforeEach(() => {
    userRepository = new UserRepositoryImpl({} as Sequelize);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("returns the platform role id for a role name", async () => {
    jest
      .spyOn(PlatformRoles, "findOne")
      .mockResolvedValue({ id: ROLE_ID, name: "admin" } as never);

    const result = await userRepository.getRoleId("admin");

    expect(result).toBe(ROLE_ID);
    expect(PlatformRoles.findOne).toHaveBeenCalledWith({
      where: { name: "admin" },
      transaction: undefined,
    });
  });

  it("throws RoleNotFoundError when the role name does not exist", async () => {
    jest.spyOn(PlatformRoles, "findOne").mockResolvedValue(null);

    const promise = userRepository.getRoleId("missing");

    await expect(promise).rejects.toBeInstanceOf(RoleNotFoundError);
  });

  it("returns the role assignment association id for a user and role", async () => {
    jest
      .spyOn(PlatformUserRoles, "findOne")
      .mockResolvedValue({ id: USER_ROLE_ID } as never);

    const result = await userRepository.getUserRole(USER_ID, ROLE_ID);

    expect(result).toBe(USER_ROLE_ID);
    expect(PlatformUserRoles.findOne).toHaveBeenCalledWith({
      where: { userId: USER_ID, roleId: ROLE_ID },
      transaction: undefined,
    });
  });

  it("throws UserRoleAssignmentNotFoundError when the assignment does not exist", async () => {
    jest.spyOn(PlatformUserRoles, "findOne").mockResolvedValue(null);

    const promise = userRepository.getUserRole(USER_ID, ROLE_ID);

    await expect(promise).rejects.toBeInstanceOf(
      UserRoleAssignmentNotFoundError,
    );
  });

  it("returns the single assigned platform role id for a user", async () => {
    jest
      .spyOn(PlatformUserRoles, "findOne")
      .mockResolvedValue({ id: USER_ROLE_ID, roleId: ROLE_ID } as never);

    const result = await userRepository.getUserPlatformRoleId(USER_ID);

    expect(result).toBe(ROLE_ID);
    expect(PlatformUserRoles.findOne).toHaveBeenCalledWith({
      where: { userId: USER_ID },
      transaction: undefined,
    });
  });

  it("throws UserRoleAssignmentNotFoundError when the user has no role", async () => {
    jest.spyOn(PlatformUserRoles, "findOne").mockResolvedValue(null);

    const promise = userRepository.getUserPlatformRoleId(USER_ID);

    await expect(promise).rejects.toBeInstanceOf(
      UserRoleAssignmentNotFoundError,
    );
  });
});
