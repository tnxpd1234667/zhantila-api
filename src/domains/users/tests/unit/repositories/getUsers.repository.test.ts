import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Sequelize } from "sequelize-typescript";
import { Op } from "sequelize";
import {
  PlatformUserRoles,
  Users,
} from "../../../../../Infrastructure/postgres-sequelize/models";
import { GetUsersRepository } from "../../../repositories/getUsers.repository";
import type { GetAllUsersParams } from "../../../types/getUsers.type";

const USER_ID = "10000000-0000-4000-8000-000000000001";
const USER_ROLE_ID = "30000000-0000-4000-8000-000000000001";

function buildUser() {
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
    platformUserRoles: [
      {
        id: USER_ROLE_ID,
        userId: USER_ID,
        roleId: "20000000-0000-4000-8000-000000000001",
      },
    ],
  } as unknown as Users;
}

function buildParams(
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

describe("GetUsersRepository", () => {
  let getUsersRepository: GetUsersRepository;

  beforeEach(() => {
    getUsersRepository = new GetUsersRepository({} as Sequelize);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("loads the user role association and exposes userRoleIds for one user", async () => {
    const user = buildUser();
    const findOneMock = jest
      .spyOn(Users, "findOne")
      .mockResolvedValue(user as never);

    const result = await getUsersRepository.getOneUser(USER_ID, false);

    expect(result).not.toBeNull();
    expect(result?.userRoleIds).toEqual([USER_ROLE_ID]);
    expect(findOneMock).toHaveBeenCalledWith(
      expect.objectContaining({
        include: [
          expect.objectContaining({
            model: PlatformUserRoles,
            as: "platformUserRoles",
            required: false,
          }),
        ],
      }),
    );
  });

  it("returns null when a single user does not exist", async () => {
    jest.spyOn(Users, "findOne").mockResolvedValue(null);

    const result = await getUsersRepository.getOneUser(USER_ID);

    expect(result).toBeNull();
  });

  it("maps each user in a paginated result to userRoleIds", async () => {
    const user = buildUser();
    const findAndCountMock = jest
      .spyOn(Users, "findAndCountAll")
      .mockResolvedValue({ rows: [user], count: 1 } as never);

    const result = await getUsersRepository.getAllUsers(buildParams());

    expect(result.data).toHaveLength(1);
    expect(result.data[0].userRoleIds).toEqual([USER_ROLE_ID]);
    expect(result.meta).toEqual({ page: 1, limit: 10, total: 1 });
    expect(findAndCountMock).toHaveBeenCalledWith(
      expect.objectContaining({
        distinct: true,
        include: [
          expect.objectContaining({
            model: PlatformUserRoles,
            as: "platformUserRoles",
            required: false,
          }),
        ],
      }),
    );
  });

  it("maps public profiles to id and display_name using a single Op.in query", async () => {
    const findAllMock = jest
      .spyOn(Users, "findAll")
      .mockResolvedValue([buildUser()] as never);

    const result = await getUsersRepository.getPublicProfileByIds([USER_ID]);

    expect(result).toEqual([{ id: USER_ID, display_name: "John Doe" }]);
    expect(findAllMock).toHaveBeenCalledTimes(1);
    expect(findAllMock).toHaveBeenCalledWith({
      where: { id: { [Op.in]: [USER_ID] } },
      attributes: ["id", "displayName"],
      transaction: undefined,
    });
  });

  it("filters with all supplied ids in a single batch query", async () => {
    const otherUserId = "10000000-0000-4000-8000-000000000003";
    const findAllMock = jest
      .spyOn(Users, "findAll")
      .mockResolvedValue([] as never);

    await getUsersRepository.getPublicProfileByIds([USER_ID, otherUserId]);

    expect(findAllMock).toHaveBeenCalledTimes(1);
    expect(findAllMock).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: { [Op.in]: [USER_ID, otherUserId] } },
      }),
    );
  });

  it("returns an empty array without querying the database for an empty id array", async () => {
    const findAllMock = jest.spyOn(Users, "findAll");

    const result = await getUsersRepository.getPublicProfileByIds([]);

    expect(result).toEqual([]);
    expect(findAllMock).not.toHaveBeenCalled();
  });

  it("uses the provided transaction", async () => {
    const transaction = { id: "transaction" } as never;
    const findAllMock = jest
      .spyOn(Users, "findAll")
      .mockResolvedValue([] as never);

    await getUsersRepository.getPublicProfileByIds([USER_ID], transaction);

    expect(findAllMock).toHaveBeenCalledWith(
      expect.objectContaining({ transaction }),
    );
  });

  it("propagates database/model errors", async () => {
    const databaseError = new Error("select failed");
    jest.spyOn(Users, "findAll").mockRejectedValue(databaseError as never);

    const promise = getUsersRepository.getPublicProfileByIds([USER_ID]);

    await expect(promise).rejects.toBe(databaseError);
  });
});
