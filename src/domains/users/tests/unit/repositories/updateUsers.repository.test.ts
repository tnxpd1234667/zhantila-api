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
import { UserUpdateRepository } from "../../../repositories/updateUsers.repository";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const LOCATION_ID = "10000000-0000-4000-8000-000000000002";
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

  describe("updateUser", () => {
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

    it("returns null without updating when the user does not exist", async () => {
      jest.spyOn(Users, "findByPk").mockResolvedValue(null);

      const result = await userUpdateRepository.updateUser(
        { userId: USER_ID, locationId: LOCATION_ID },
        transaction,
      );

      expect(result).toBeNull();
      expect(Users.findByPk).toHaveBeenCalledWith(USER_ID, { transaction });
    });

    it("propagates database errors from the user lookup", async () => {
      const databaseError = new Error("user lookup failed");
      jest.spyOn(Users, "findByPk").mockRejectedValue(databaseError);

      const promise = userUpdateRepository.updateUser(
        { userId: USER_ID },
        transaction,
      );

      await expect(promise).rejects.toBe(databaseError);
    });

    it("propagates database errors from the user update", async () => {
      const databaseError = new Error("user update failed");
      const updateMock = jest.fn<(...args: unknown[]) => Promise<void>>();
      updateMock.mockRejectedValue(databaseError);
      const user = { id: USER_ID, update: updateMock } as unknown as Users;
      jest.spyOn(Users, "findByPk").mockResolvedValue(user);

      const promise = userUpdateRepository.updateUser(
        { userId: USER_ID, displayName: "New Name" },
        transaction,
      );

      await expect(promise).rejects.toBe(databaseError);
      expect(updateMock).toHaveBeenCalledWith(
        { displayName: "New Name" },
        { transaction },
      );
    });
  });

  describe("updateUserRole", () => {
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

    it("returns null without updating when the assignment does not exist", async () => {
      jest.spyOn(PlatformUserRoles, "findByPk").mockResolvedValue(null);

      const result = await userUpdateRepository.updateUserRole(
        USER_ROLE_ID,
        ROLE_ID,
        transaction,
      );

      expect(result).toBeNull();
      expect(PlatformUserRoles.findByPk).toHaveBeenCalledWith(USER_ROLE_ID, {
        transaction,
      });
    });

    it("propagates database errors from the assignment lookup", async () => {
      const databaseError = new Error("assignment lookup failed");
      jest
        .spyOn(PlatformUserRoles, "findByPk")
        .mockRejectedValue(databaseError);

      const promise = userUpdateRepository.updateUserRole(
        USER_ROLE_ID,
        ROLE_ID,
        transaction,
      );

      await expect(promise).rejects.toBe(databaseError);
    });
  });
});
