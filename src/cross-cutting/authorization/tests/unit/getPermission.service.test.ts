import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import { RoleNotFoundError } from "../../errors/authorization.errors";
import { GetPermissionRepository } from "../../repository/getPermission.repository";
import { GetPermissionService } from "../../service/getPermission.service";

describe("GetPermissionService.checkRoleHierarchy", () => {
  let getPermissionService: GetPermissionService;
  let getPermissionRepository: jest.Mocked<GetPermissionRepository>;

  beforeEach(() => {
    getPermissionRepository = {
      hasPermission: jest.fn(),
      findPermissionsBySessionId: jest.fn(),
      getRoleHierarchy: jest.fn(),
    } as unknown as jest.Mocked<GetPermissionRepository>;

    getPermissionService = new GetPermissionService(
      getPermissionRepository,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("rejects a new role whose weight is greater than or equal to the actor", async () => {
    getPermissionRepository.getRoleHierarchy.mockResolvedValue({
      actorRoleWeight: 3,
      newRoleWeight: 3,
      targetUserRoleWeight: 1,
    });

    const result = await getPermissionService.checkRoleHierarchy(
      "actor-role",
      "new-role",
      "target-role",
    );

    expect(result).toBe(false);
    expect(getPermissionRepository.getRoleHierarchy).toHaveBeenCalledWith(
      "actor-role",
      "new-role",
      "target-role",
    );
  });

  it("rejects a target whose weight is greater than or equal to the actor", async () => {
    getPermissionRepository.getRoleHierarchy.mockResolvedValue({
      actorRoleWeight: 3,
      newRoleWeight: 2,
      targetUserRoleWeight: 4,
    });

    const result = await getPermissionService.checkRoleHierarchy(
      "actor-role",
      "new-role",
      "target-role",
    );

    expect(result).toBe(false);
  });

  it("allows a lower new role when the target is also lower than the actor", async () => {
    getPermissionRepository.getRoleHierarchy.mockResolvedValue({
      actorRoleWeight: 4,
      newRoleWeight: 3,
      targetUserRoleWeight: 1,
    });

    const result = await getPermissionService.checkRoleHierarchy(
      "actor-role",
      "new-role",
      "target-role",
    );

    expect(result).toBe(true);
  });

  it("throws RoleNotFoundError when hierarchy information is missing", async () => {
    getPermissionRepository.getRoleHierarchy.mockResolvedValue(null);

    const promise = getPermissionService.checkRoleHierarchy(
      "actor-role",
      "new-role",
      "target-role",
    );

    await expect(promise).rejects.toBeInstanceOf(RoleNotFoundError);
  });
});
