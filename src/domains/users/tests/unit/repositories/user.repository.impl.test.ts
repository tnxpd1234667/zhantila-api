import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Sequelize } from "sequelize-typescript";
import type { Transaction } from "sequelize";
import {
  PlatformRoles,
  PlatformUserRoles,
} from "../../../../../Infrastructure/postgres-sequelize/models";
import { UserRepositoryImpl } from "../../../repositories/user.repository.impl";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const ROLE_ID = "20000000-0000-4000-8000-000000000001";
const USER_ROLE_ID = "30000000-0000-4000-8000-000000000001";

describe("UserRepositoryImpl role lookups", () => {
  let userRepository: UserRepositoryImpl;
  let transaction: Transaction;

  beforeEach(() => {
    userRepository = new UserRepositoryImpl({} as Sequelize);
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("getRoleId", () => {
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

    it("returns null when the role name does not exist", async () => {
      jest.spyOn(PlatformRoles, "findOne").mockResolvedValue(null);

      const result = await userRepository.getRoleId("missing");

      expect(result).toBeNull();
      expect(PlatformRoles.findOne).toHaveBeenCalledWith({
        where: { name: "missing" },
        transaction: undefined,
      });
    });

    it("forwards the transaction to the query", async () => {
      jest
        .spyOn(PlatformRoles, "findOne")
        .mockResolvedValue({ id: ROLE_ID, name: "admin" } as never);

      await userRepository.getRoleId("admin", transaction);

      expect(PlatformRoles.findOne).toHaveBeenCalledWith({
        where: { name: "admin" },
        transaction,
      });
    });

    it("propagates database errors", async () => {
      const databaseError = new Error("role lookup failed");
      jest.spyOn(PlatformRoles, "findOne").mockRejectedValue(databaseError);

      const promise = userRepository.getRoleId("admin");

      await expect(promise).rejects.toBe(databaseError);
    });
  });

  describe("getUserRole", () => {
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

    it("returns null when the assignment does not exist", async () => {
      jest.spyOn(PlatformUserRoles, "findOne").mockResolvedValue(null);

      const result = await userRepository.getUserRole(USER_ID, ROLE_ID);

      expect(result).toBeNull();
      expect(PlatformUserRoles.findOne).toHaveBeenCalledWith({
        where: { userId: USER_ID, roleId: ROLE_ID },
        transaction: undefined,
      });
    });

    it("forwards the transaction to the query", async () => {
      jest
        .spyOn(PlatformUserRoles, "findOne")
        .mockResolvedValue({ id: USER_ROLE_ID } as never);

      await userRepository.getUserRole(USER_ID, ROLE_ID, transaction);

      expect(PlatformUserRoles.findOne).toHaveBeenCalledWith({
        where: { userId: USER_ID, roleId: ROLE_ID },
        transaction,
      });
    });

    it("propagates database errors", async () => {
      const databaseError = new Error("assignment lookup failed");
      jest
        .spyOn(PlatformUserRoles, "findOne")
        .mockRejectedValue(databaseError);

      const promise = userRepository.getUserRole(USER_ID, ROLE_ID);

      await expect(promise).rejects.toBe(databaseError);
    });
  });

  describe("getUserPlatformRoleId", () => {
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

    it("returns null when the user has no role", async () => {
      jest.spyOn(PlatformUserRoles, "findOne").mockResolvedValue(null);

      const result = await userRepository.getUserPlatformRoleId(USER_ID);

      expect(result).toBeNull();
      expect(PlatformUserRoles.findOne).toHaveBeenCalledWith({
        where: { userId: USER_ID },
        transaction: undefined,
      });
    });

    it("forwards the transaction to the query", async () => {
      jest
        .spyOn(PlatformUserRoles, "findOne")
        .mockResolvedValue({ id: USER_ROLE_ID, roleId: ROLE_ID } as never);

      await userRepository.getUserPlatformRoleId(USER_ID, transaction);

      expect(PlatformUserRoles.findOne).toHaveBeenCalledWith({
        where: { userId: USER_ID },
        transaction,
      });
    });

    it("propagates database errors", async () => {
      const databaseError = new Error("user role lookup failed");
      jest
        .spyOn(PlatformUserRoles, "findOne")
        .mockRejectedValue(databaseError);

      const promise = userRepository.getUserPlatformRoleId(USER_ID);

      await expect(promise).rejects.toBe(databaseError);
    });
  });
});
