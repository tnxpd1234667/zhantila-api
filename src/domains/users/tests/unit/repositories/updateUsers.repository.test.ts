import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import {
  PlatformUserRoles,
  Users,
} from "../../../../../Infrastructure/postgres-sequelize/models";
import {
  UserNotFoundError,
  UserRoleAssignmentNotFoundError,
} from "../../../errors/user.errors";
import { UserUpdateRepository } from "../../../repositories/updateUsers.repository";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const ROLE_ID = "20000000-0000-4000-8000-000000000002";
const USER_ROLE_ID = "30000000-0000-4000-8000-000000000001";

describe("UserUpdateRepository", () => {
  let userUpdateRepository: UserUpdateRepository;
  let transaction: Transaction;

  beforeEach(() => {
    userUpdateRepository = new UserUpdateRepository();
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("updates only the provided profile fields and returns the user", async () => {
    const updateMock = jest.fn<(...args: unknown[]) => Promise<void>>();
    updateMock.mockResolvedValue(undefined);
    const user = { id: USER_ID, update: updateMock } as unknown as Users;
    jest.spyOn(Users, "findByPk").mockResolvedValue(user);

    const result = await userUpdateRepository.updateUser(
      {
        userId: USER_ID,
        displayName: "New Name",
      },
      transaction,
    );

    expect(result).toBe(user);
    expect(Users.findByPk).toHaveBeenCalledWith(USER_ID, { transaction });
    expect(updateMock).toHaveBeenCalledWith(
      { displayName: "New Name" },
      { transaction },
    );
  });

  it("throws UserNotFoundError when the user does not exist", async () => {
    jest.spyOn(Users, "findByPk").mockResolvedValue(null);

    const promise = userUpdateRepository.updateUser(
      { userId: USER_ID, locationId: ROLE_ID },
      transaction,
    );

    await expect(promise).rejects.toBeInstanceOf(UserNotFoundError);
  });

  it("updates the existing role assignment using its association id", async () => {
    const updateMock = jest.fn<(...args: unknown[]) => Promise<void>>();
    updateMock.mockResolvedValue(undefined);
    const userRole = {
      id: USER_ROLE_ID,
      roleId: ROLE_ID,
      update: updateMock,
    } as unknown as PlatformUserRoles;
    jest.spyOn(PlatformUserRoles, "findByPk").mockResolvedValue(userRole);

    const result = await userUpdateRepository.updateUserRole(
      USER_ROLE_ID,
      ROLE_ID,
      transaction,
    );

    expect(result).toBe(userRole);
    expect(PlatformUserRoles.findByPk).toHaveBeenCalledWith(USER_ROLE_ID, {
      transaction,
    });
    expect(updateMock).toHaveBeenCalledWith(
      { roleId: ROLE_ID },
      { transaction },
    );
  });

  it("throws UserRoleAssignmentNotFoundError when the assignment does not exist", async () => {
    jest.spyOn(PlatformUserRoles, "findByPk").mockResolvedValue(null);

    const promise = userUpdateRepository.updateUserRole(
      USER_ROLE_ID,
      ROLE_ID,
      transaction,
    );

    await expect(promise).rejects.toBeInstanceOf(
      UserRoleAssignmentNotFoundError,
    );
  });
});
