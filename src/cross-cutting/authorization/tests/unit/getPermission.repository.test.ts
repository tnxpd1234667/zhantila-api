import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type Redis from "ioredis";
import { PlatformRoles } from "../../../../Infrastructure/postgres-sequelize/models";
import { GetPermissionRepository } from "../../repository/getPermission.repository";

const ACTOR_ROLE_ID = "20000000-0000-4000-8000-000000000004";
const NEW_ROLE_ID = "20000000-0000-4000-8000-000000000003";
const TARGET_ROLE_ID = "20000000-0000-4000-8000-000000000001";

describe("GetPermissionRepository.getRoleHierarchy", () => {
  let getPermissionRepository: GetPermissionRepository;

  beforeEach(() => {
    getPermissionRepository = new GetPermissionRepository({} as Redis);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("returns the weights for the actor, new, and target roles", async () => {
    jest.spyOn(PlatformRoles, "findAll").mockResolvedValue([
      { id: ACTOR_ROLE_ID, weight: 4 },
      { id: NEW_ROLE_ID, weight: 3 },
      { id: TARGET_ROLE_ID, weight: 1 },
    ] as never);

    const result = await getPermissionRepository.getRoleHierarchy(
      ACTOR_ROLE_ID,
      NEW_ROLE_ID,
      TARGET_ROLE_ID,
    );

    expect(result).toEqual({
      actorRoleWeight: 4,
      newRoleWeight: 3,
      targetUserRoleWeight: 1,
    });
  });

  it("returns null when any role weight cannot be found", async () => {
    jest.spyOn(PlatformRoles, "findAll").mockResolvedValue([
      { id: ACTOR_ROLE_ID, weight: 4 },
    ] as never);

    const result = await getPermissionRepository.getRoleHierarchy(
      ACTOR_ROLE_ID,
      NEW_ROLE_ID,
      TARGET_ROLE_ID,
    );

    expect(result).toBeNull();
  });
});
