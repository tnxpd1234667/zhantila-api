import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import type { GetPermissionService } from "../../../../../../src/cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../../../../src/cross-cutting/error_handling/application-error";
import type { GetLocationSchema } from "../../../../../../src/domains/locations/response-schemas/getLocations.schema";
import type { GetLocationsService } from "../../../../../../src/domains/locations/services/getLocations.service";
import { ForbiddenError } from "../../../../../../src/domains/users/errors/user.errors";
import type { PublicUserProfile } from "../../../../../../src/domains/users/types/PublicUserProfile";
import type { GetUsersService } from "../../../../../../src/domains/users/services/getUsers.service";
import {
  LocationRequestNotFoundError,
  LocationRequestReadError,
} from "../../../../../../src/domains/location-requests/errors/locationRequest.errors";
import type { GetLocationRequestsRepository } from "../../../../../../src/domains/location-requests/repositories/getLocationRequests.repository";
import { GetLocationRequestsService } from "../../../../../../src/domains/location-requests/services/getLocationRequests.service";
import type {
  GetAllLocationRequestsParams,
  LocationRequestRecord,
  LocationRequestsPage,
} from "../../../../../../src/domains/location-requests/types/getLocationRequests.type";

const USER_ID = "20000000-0000-4000-8000-000000000001";
const OTHER_USER_ID = "20000000-0000-4000-8000-000000000002";
const REQUEST_ID = "30000000-0000-4000-8000-000000000001";
const SECOND_REQUEST_ID = "30000000-0000-4000-8000-000000000002";
const PARENT_ID = "10000000-0000-4000-8000-000000000002";
const SECOND_PARENT_ID = "10000000-0000-4000-8000-000000000003";

function buildParams(
  overrides: Partial<GetAllLocationRequestsParams> = {},
): GetAllLocationRequestsParams {
  return {
    limit: 10,
    page: 1,
    order: "desc",
    ...overrides,
  };
}

function buildRecord(
  overrides: Partial<LocationRequestRecord> = {},
): LocationRequestRecord {
  return {
    id: REQUEST_ID,
    requested_name: "Bole",
    requested_type: "district",
    parent_location_id: PARENT_ID,
    country_code: "ET",
    latitude: 9.032,
    longitude: 38.7469,
    status: "pending",
    requested_by_user_id: USER_ID,
    created_at: new Date("2026-11-17T00:00:00.000Z"),
    updated_at: new Date("2026-11-17T00:01:00.000Z"),
    ...overrides,
  };
}

function buildPage(records: LocationRequestRecord[]): LocationRequestsPage {
  return { data: records, meta: { page: 2, limit: 10, total: 23 } };
}

function buildLocation(
  id: string,
  name: string,
): GetLocationSchema {
  return {
    id,
    name,
    type: "country",
    country_code: "ET",
    latitude: null,
    longitude: null,
    parent_location: null,
  };
}

function buildProfile(id: string, displayName: string): PublicUserProfile {
  return { id, display_name: displayName };
}

describe("GetLocationRequestsService", () => {
  let service: GetLocationRequestsService;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let getLocationsService: jest.Mocked<GetLocationsService>;
  let getUsersService: jest.Mocked<GetUsersService>;
  let repository: jest.Mocked<GetLocationRequestsRepository>;
  let transaction: Transaction;

  beforeEach(() => {
    transaction = { id: "transaction" } as unknown as Transaction;

    getPermissionService = {
      getPermission: jest.fn(),
    } as unknown as jest.Mocked<GetPermissionService>;
    getLocationsService = {
      getOneLocation: jest.fn(),
      getLocationsByIds: jest.fn(),
    } as unknown as jest.Mocked<GetLocationsService>;
    getUsersService = {
      getPublicProfilesByIds: jest.fn(),
    } as unknown as jest.Mocked<GetUsersService>;
    repository = {
      getAllLocationRequests: jest.fn(),
      getOneLocationRequest: jest.fn(),
    } as unknown as jest.Mocked<GetLocationRequestsRepository>;

    service = new GetLocationRequestsService(
      getPermissionService,
      getLocationsService,
      getUsersService,
      repository,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("getAllLocationRequests", () => {
    it("allows access with read_all and checks that exact permission", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getAllLocationRequests.mockResolvedValue(buildPage([]));

      const result = await service.getAllLocationRequests(
        USER_ID,
        buildParams(),
      );

      expect(result.meta).toEqual({ page: 2, limit: 10, total: 23 });
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "location_request.read_all",
      );
      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
    });

    it("throws ForbiddenError when read_all is denied and no requester filter is supplied", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = service.getAllLocationRequests(USER_ID, buildParams());

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(repository.getAllLocationRequests).not.toHaveBeenCalled();
    });

    it("throws ForbiddenError when read_all is denied and another user id is supplied", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = service.getAllLocationRequests(
        USER_ID,
        buildParams({ requested_by_user_id: OTHER_USER_ID }),
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(repository.getAllLocationRequests).not.toHaveBeenCalled();
    });

    it("requires read_self when read_all is denied and the filter is the authenticated user", async () => {
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permission) =>
          permission === "location_request.read_self",
      );
      repository.getAllLocationRequests.mockResolvedValue(buildPage([]));

      const result = await service.getAllLocationRequests(
        USER_ID,
        buildParams({ requested_by_user_id: USER_ID }),
      );

      expect(result).toEqual(buildPage([]));
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "location_request.read_self",
      );
    });

    it("throws ForbiddenError when read_self is denied", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = service.getAllLocationRequests(
        USER_ID,
        buildParams({ requested_by_user_id: USER_ID }),
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(repository.getAllLocationRequests).not.toHaveBeenCalled();
    });

    it("does not require read_self when read_all is granted", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getAllLocationRequests.mockResolvedValue(buildPage([]));

      await service.getAllLocationRequests(USER_ID, buildParams());

      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
    });

    it("overrides the client filter with the authenticated user id when read_all is denied", async () => {
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permission) =>
          permission === "location_request.read_self",
      );
      const params = buildParams({ requested_by_user_id: USER_ID, limit: 5 });
      repository.getAllLocationRequests.mockResolvedValue(buildPage([]));

      await service.getAllLocationRequests(USER_ID, params);

      expect(repository.getAllLocationRequests).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 5, requested_by_user_id: USER_ID }),
        undefined,
      );
    });

    it("preserves the optional requester filter for an admin with read_all", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getAllLocationRequests.mockResolvedValue(buildPage([]));

      await service.getAllLocationRequests(
        USER_ID,
        buildParams({ requested_by_user_id: OTHER_USER_ID }),
      );

      expect(repository.getAllLocationRequests).toHaveBeenCalledWith(
        expect.objectContaining({ requested_by_user_id: OTHER_USER_ID }),
        undefined,
      );
    });

    it("passes the complete payload to the repository", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getAllLocationRequests.mockResolvedValue(buildPage([]));
      const params = buildParams({
        limit: 25,
        page: 4,
        order: "asc",
        search: "Bole",
        requested_type: "district",
        parent_location_id: PARENT_ID,
        status: "pending",
        country_code: "ET",
      });

      await service.getAllLocationRequests(USER_ID, params);

      expect(repository.getAllLocationRequests).toHaveBeenCalledWith(
        params,
        undefined,
      );
    });

    it("deduplicates non-null parent ids into a single batch call", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getAllLocationRequests.mockResolvedValue(
        buildPage([
          buildRecord(),
          buildRecord({ id: SECOND_REQUEST_ID }),
          buildRecord({ id: SECOND_REQUEST_ID, parent_location_id: null }),
        ]),
      );
      getLocationsService.getLocationsByIds.mockResolvedValue([
        buildLocation(PARENT_ID, "Ethiopia") as never,
      ]);
      getUsersService.getPublicProfilesByIds.mockResolvedValue([]);

      await service.getAllLocationRequests(USER_ID, buildParams());

      expect(getLocationsService.getLocationsByIds).toHaveBeenCalledTimes(1);
      expect(getLocationsService.getLocationsByIds).toHaveBeenCalledWith(
        [PARENT_ID],
        undefined,
      );
    });

    it("does not call the locations batch service when all parent ids are null", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getAllLocationRequests.mockResolvedValue(
        buildPage([buildRecord({ parent_location_id: null })]),
      );
      getUsersService.getPublicProfilesByIds.mockResolvedValue([]);

      const result = await service.getAllLocationRequests(
        USER_ID,
        buildParams(),
      );

      expect(getLocationsService.getLocationsByIds).not.toHaveBeenCalled();
      expect(result.data[0].parent_location).toBeNull();
    });

    it("maps parent locations by id regardless of batch response order", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getAllLocationRequests.mockResolvedValue(
        buildPage([
          buildRecord({ parent_location_id: PARENT_ID }),
          buildRecord({
            id: SECOND_REQUEST_ID,
            parent_location_id: SECOND_PARENT_ID,
          }),
        ]),
      );
      getLocationsService.getLocationsByIds.mockResolvedValue([
        buildLocation(SECOND_PARENT_ID, "Addis Ababa") as never,
        buildLocation(PARENT_ID, "Ethiopia") as never,
      ]);
      getUsersService.getPublicProfilesByIds.mockResolvedValue([]);

      const result = await service.getAllLocationRequests(
        USER_ID,
        buildParams(),
      );

      expect(result.data[0].parent_location).toEqual({
        id: PARENT_ID,
        name: "Ethiopia",
      });
      expect(result.data[1].parent_location).toEqual({
        id: SECOND_PARENT_ID,
        name: "Addis Ababa",
      });
    });

    it("maps a null parent when the batch service omits a parent id", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getAllLocationRequests.mockResolvedValue(
        buildPage([buildRecord()]),
      );
      getLocationsService.getLocationsByIds.mockResolvedValue([]);
      getUsersService.getPublicProfilesByIds.mockResolvedValue([]);

      const result = await service.getAllLocationRequests(
        USER_ID,
        buildParams(),
      );

      expect(result.data[0].parent_location).toBeNull();
    });

    it("deduplicates non-null requester ids into a single batch call", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getAllLocationRequests.mockResolvedValue(
        buildPage([
          buildRecord(),
          buildRecord({ id: SECOND_REQUEST_ID }),
          buildRecord({ id: SECOND_REQUEST_ID, requested_by_user_id: null }),
        ]),
      );
      getLocationsService.getLocationsByIds.mockResolvedValue([]);
      getUsersService.getPublicProfilesByIds.mockResolvedValue([
        buildProfile(USER_ID, "Abebe"),
      ]);

      await service.getAllLocationRequests(USER_ID, buildParams());

      expect(getUsersService.getPublicProfilesByIds).toHaveBeenCalledTimes(1);
      expect(getUsersService.getPublicProfilesByIds).toHaveBeenCalledWith(
        [USER_ID],
        undefined,
      );
    });

    it("does not call the users batch service when all requester ids are null", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getAllLocationRequests.mockResolvedValue(
        buildPage([buildRecord({ requested_by_user_id: null })]),
      );
      getLocationsService.getLocationsByIds.mockResolvedValue([]);

      const result = await service.getAllLocationRequests(
        USER_ID,
        buildParams(),
      );

      expect(getUsersService.getPublicProfilesByIds).not.toHaveBeenCalled();
      expect(result.data[0].requested_by_user_id).toBeNull();
      expect(result.data[0].requested_by_user).toBeNull();
    });

    it("maps public profiles by id and exposes only id and display_name", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getAllLocationRequests.mockResolvedValue(
        buildPage([
          buildRecord({ requested_by_user_id: USER_ID }),
          buildRecord({
            id: SECOND_REQUEST_ID,
            requested_by_user_id: OTHER_USER_ID,
          }),
        ]),
      );
      getLocationsService.getLocationsByIds.mockResolvedValue([]);
      getUsersService.getPublicProfilesByIds.mockResolvedValue([
        buildProfile(OTHER_USER_ID, "Chala"),
        buildProfile(USER_ID, "Abebe"),
      ]);

      const result = await service.getAllLocationRequests(
        USER_ID,
        buildParams(),
      );

      expect(result.data[0].requested_by_user_id).toBe(USER_ID);
      expect(result.data[0].requested_by_user).toEqual({
        id: USER_ID,
        display_name: "Abebe",
      });
      expect(result.data[1].requested_by_user_id).toBe(OTHER_USER_ID);
      expect(result.data[1].requested_by_user).toEqual({
        id: OTHER_USER_ID,
        display_name: "Chala",
      });
      expect(result.data[0].requested_by_user).not.toHaveProperty("email");
    });

    it("maps a null requester when the batch service omits a profile", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getAllLocationRequests.mockResolvedValue(
        buildPage([buildRecord()]),
      );
      getLocationsService.getLocationsByIds.mockResolvedValue([]);
      getUsersService.getPublicProfilesByIds.mockResolvedValue([]);

      const result = await service.getAllLocationRequests(
        USER_ID,
        buildParams(),
      );

      expect(result.data[0].requested_by_user_id).toBe(USER_ID);
      expect(result.data[0].requested_by_user).toBeNull();
    });

    it("propagates the transaction to the repository and batch services", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getAllLocationRequests.mockResolvedValue(
        buildPage([buildRecord()]),
      );
      getLocationsService.getLocationsByIds.mockResolvedValue([]);
      getUsersService.getPublicProfilesByIds.mockResolvedValue([]);

      await service.getAllLocationRequests(USER_ID, buildParams(), transaction);

      expect(repository.getAllLocationRequests).toHaveBeenCalledWith(
        expect.anything(),
        transaction,
      );
      expect(getLocationsService.getLocationsByIds).toHaveBeenCalledWith(
        [PARENT_ID],
        transaction,
      );
      expect(getUsersService.getPublicProfilesByIds).toHaveBeenCalledWith(
        [USER_ID],
        transaction,
      );
    });

    it("preserves pagination metadata and record order after enrichment", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getAllLocationRequests.mockResolvedValue(
        buildPage([
          buildRecord({ id: SECOND_REQUEST_ID, requested_name: "Second" }),
          buildRecord({ id: REQUEST_ID, requested_name: "First" }),
        ]),
      );
      getLocationsService.getLocationsByIds.mockResolvedValue([]);
      getUsersService.getPublicProfilesByIds.mockResolvedValue([]);

      const result = await service.getAllLocationRequests(
        USER_ID,
        buildParams(),
      );

      expect(result.meta).toEqual({ page: 2, limit: 10, total: 23 });
      expect(result.data.map((item) => item.requested_name)).toEqual([
        "Second",
        "First",
      ]);
    });

    it("wraps repository database errors with the original cause", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      const databaseError = new Error("select failed");
      repository.getAllLocationRequests.mockRejectedValue(databaseError);

      const promise = service.getAllLocationRequests(USER_ID, buildParams());

      await expect(promise).rejects.toBeInstanceOf(LocationRequestReadError);
      await expect(promise).rejects.toMatchObject({
        code: "LOCATION_REQUEST_READ_FAILED",
        cause: databaseError,
      });
    });

    it("wraps unexpected dependent-service failures and preserves application errors", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getAllLocationRequests.mockResolvedValue(
        buildPage([buildRecord()]),
      );
      const dependentError = new Error("location service failed");
      getLocationsService.getLocationsByIds.mockRejectedValue(dependentError);

      await expect(
        service.getAllLocationRequests(USER_ID, buildParams()),
      ).rejects.toMatchObject({ cause: dependentError });

      const applicationError = new ApplicationError("already failed", {
        statusCode: 400,
        code: "EXISTING",
      });
      getLocationsService.getLocationsByIds.mockRejectedValue(applicationError);

      await expect(
        service.getAllLocationRequests(USER_ID, buildParams()),
      ).rejects.toBe(applicationError);
    });
  });

  describe("getOneLocationRequest", () => {
    it("allows read_one holders to read any request with full enrichment", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getOneLocationRequest.mockResolvedValue(buildRecord());
      getLocationsService.getOneLocation.mockResolvedValue(
        buildLocation(PARENT_ID, "Ethiopia"),
      );
      getUsersService.getPublicProfilesByIds.mockResolvedValue([
        buildProfile(USER_ID, "Abebe"),
      ]);

      const result = await service.getOneLocationRequest(
        OTHER_USER_ID,
        REQUEST_ID,
      );

      expect(result).toEqual({
        id: REQUEST_ID,
        requested_name: "Bole",
        requested_type: "district",
        parent_location: { id: PARENT_ID, name: "Ethiopia" },
        country_code: "ET",
        latitude: 9.032,
        longitude: 38.7469,
        status: "pending",
        requested_by_user_id: USER_ID,
        requested_by_user: { id: USER_ID, display_name: "Abebe" },
        created_at: new Date("2026-11-17T00:00:00.000Z"),
        updated_at: new Date("2026-11-17T00:01:00.000Z"),
      });
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        OTHER_USER_ID,
        "location_request.read_one",
      );
      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
    });

    it("allows owners with read_self when read_one is denied", async () => {
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permission) =>
          permission === "location_request.read_self",
      );
      repository.getOneLocationRequest.mockResolvedValue(buildRecord());
      getUsersService.getPublicProfilesByIds.mockResolvedValue([]);

      const result = await service.getOneLocationRequest(USER_ID, REQUEST_ID);

      expect(result.id).toBe(REQUEST_ID);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "location_request.read_self",
      );
    });

    it("throws ForbiddenError when read_one is denied for another user's request", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);
      repository.getOneLocationRequest.mockResolvedValue(buildRecord());

      const promise = service.getOneLocationRequest(OTHER_USER_ID, REQUEST_ID);

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(getLocationsService.getOneLocation).not.toHaveBeenCalled();
      expect(getUsersService.getPublicProfilesByIds).not.toHaveBeenCalled();
    });

    it("throws ForbiddenError for a missing requester id when read_one is denied", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);
      repository.getOneLocationRequest.mockResolvedValue(
        buildRecord({ requested_by_user_id: null }),
      );

      const promise = service.getOneLocationRequest(USER_ID, REQUEST_ID);

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("throws ForbiddenError when read_self is denied", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);
      repository.getOneLocationRequest.mockResolvedValue(buildRecord());

      const promise = service.getOneLocationRequest(USER_ID, REQUEST_ID);

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
    });

    it("throws NotFound when the request does not exist", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);
      repository.getOneLocationRequest.mockResolvedValue(null);

      const promise = service.getOneLocationRequest(USER_ID, REQUEST_ID);

      await expect(promise).rejects.toBeInstanceOf(LocationRequestNotFoundError);
      expect(getLocationsService.getOneLocation).not.toHaveBeenCalled();
    });

    it("enriches a parent location and a null parent", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getOneLocationRequest.mockResolvedValue(buildRecord());
      getLocationsService.getOneLocation.mockResolvedValue(
        buildLocation(PARENT_ID, "Ethiopia"),
      );
      getUsersService.getPublicProfilesByIds.mockResolvedValue([]);

      const withParent = await service.getOneLocationRequest(
        USER_ID,
        REQUEST_ID,
      );
      expect(withParent.parent_location).toEqual({
        id: PARENT_ID,
        name: "Ethiopia",
      });

      repository.getOneLocationRequest.mockResolvedValue(
        buildRecord({ parent_location_id: null }),
      );

      const withoutParent = await service.getOneLocationRequest(
        USER_ID,
        REQUEST_ID,
      );
      expect(withoutParent.parent_location).toBeNull();
      expect(getLocationsService.getOneLocation).toHaveBeenCalledTimes(1);
    });

    it("enriches the requester profile and handles a missing profile", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getOneLocationRequest.mockResolvedValue(buildRecord());
      getUsersService.getPublicProfilesByIds.mockResolvedValue([
        buildProfile(USER_ID, "Abebe"),
      ]);

      const withProfile = await service.getOneLocationRequest(
        USER_ID,
        REQUEST_ID,
      );
      expect(withProfile.requested_by_user).toEqual({
        id: USER_ID,
        display_name: "Abebe",
      });

      getUsersService.getPublicProfilesByIds.mockResolvedValue([]);

      const withoutProfile = await service.getOneLocationRequest(
        USER_ID,
        REQUEST_ID,
      );
      expect(withoutProfile.requested_by_user).toBeNull();
    });

    it("passes a one-element id array to the batch user service", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getOneLocationRequest.mockResolvedValue(buildRecord());
      getUsersService.getPublicProfilesByIds.mockResolvedValue([]);

      await service.getOneLocationRequest(USER_ID, REQUEST_ID);

      expect(getUsersService.getPublicProfilesByIds).toHaveBeenCalledWith(
        [USER_ID],
        undefined,
      );
    });

    it("propagates the transaction to the repository and enrichment services", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      repository.getOneLocationRequest.mockResolvedValue(buildRecord());
      getLocationsService.getOneLocation.mockResolvedValue(
        buildLocation(PARENT_ID, "Ethiopia"),
      );
      getUsersService.getPublicProfilesByIds.mockResolvedValue([]);

      await service.getOneLocationRequest(
        USER_ID,
        REQUEST_ID,
        transaction,
      );

      expect(repository.getOneLocationRequest).toHaveBeenCalledWith(
        REQUEST_ID,
        transaction,
      );
      expect(getLocationsService.getOneLocation).toHaveBeenCalledWith(
        PARENT_ID,
        transaction,
      );
      expect(getUsersService.getPublicProfilesByIds).toHaveBeenCalledWith(
        [USER_ID],
        transaction,
      );
    });

    it("wraps repository database errors and preserves application errors", async () => {
      getPermissionService.getPermission.mockResolvedValue(true);
      const databaseError = new Error("select failed");
      repository.getOneLocationRequest.mockRejectedValue(databaseError);

      const promise = service.getOneLocationRequest(USER_ID, REQUEST_ID);
      await expect(promise).rejects.toBeInstanceOf(LocationRequestReadError);
      await expect(promise).rejects.toMatchObject({ cause: databaseError });

      const applicationError = new ApplicationError("already failed", {
        statusCode: 400,
        code: "EXISTING",
      });
      repository.getOneLocationRequest.mockRejectedValue(applicationError);

      await expect(
        service.getOneLocationRequest(USER_ID, REQUEST_ID),
      ).rejects.toBe(applicationError);
    });

    it("does not perform enrichment when authorization fails", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);
      repository.getOneLocationRequest.mockResolvedValue(buildRecord());

      await expect(
        service.getOneLocationRequest(OTHER_USER_ID, REQUEST_ID),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(repository.getOneLocationRequest).toHaveBeenCalledTimes(1);
      expect(getLocationsService.getOneLocation).not.toHaveBeenCalled();
      expect(getUsersService.getPublicProfilesByIds).not.toHaveBeenCalled();
    });
  });
});
