import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import type { GetPermissionService } from "../../../../../../src/cross-cutting/authorization/service/getPermission.service";
import { ApplicationError } from "../../../../../../src/cross-cutting/error_handling/application-error";
import {
  LocationCountryCodeMismatchError,
  LocationNotFoundError,
} from "../../../../../../src/domains/locations/errors/location.errors";
import type { GetLocationSchema } from "../../../../../../src/domains/locations/response-schemas/getLocations.schema";
import type { GetLocationsService } from "../../../../../../src/domains/locations/services/getLocations.service";
import { ForbiddenError } from "../../../../../../src/domains/users/errors/user.errors";
import {
  LocationRequestNotFoundError,
  LocationRequestUpdateError,
} from "../../../../../../src/domains/location-requests/errors/locationRequest.errors";
import type { GetLocationRequestsRepository } from "../../../../../../src/domains/location-requests/repositories/getLocationRequests.repository";
import type { UpdateLocationRequestsRepository } from "../../../../../../src/domains/location-requests/repositories/updateLocationRequests.repository";
import type { UpdateLocationRequest } from "../../../../../../src/domains/location-requests/request-schemas/updateLocationRequests.schema";
import type { UpdateLocationRequestResponse } from "../../../../../../src/domains/location-requests/response-schemas/updateLocationRequests.schema";
import { UpdateLocationRequestsService } from "../../../../../../src/domains/location-requests/services/updateLocationRequests.service";
import type { LocationRequestRecord } from "../../../../../../src/domains/location-requests/types/getLocationRequests.type";

const USER_ID = "20000000-0000-4000-8000-000000000001";
const OTHER_USER_ID = "20000000-0000-4000-8000-000000000002";
const REQUEST_ID = "30000000-0000-4000-8000-000000000001";
const PARENT_ID = "10000000-0000-4000-8000-000000000002";

function buildPayload(
  overrides: Partial<UpdateLocationRequest> = {},
): UpdateLocationRequest {
  return { requested_name: "Bole", ...overrides };
}

function buildExisting(
  overrides: Partial<LocationRequestRecord> = {},
): LocationRequestRecord {
  return {
    id: REQUEST_ID,
    requested_name: "Bole",
    requested_type: "district",
    parent_location_id: null,
    country_code: "ET",
    latitude: null,
    longitude: null,
    status: "pending",
    requested_by_user_id: USER_ID,
    created_at: new Date("2026-11-17T00:00:00.000Z"),
    updated_at: new Date("2026-11-17T00:01:00.000Z"),
    ...overrides,
  };
}

function buildUpdated(
  overrides: Partial<UpdateLocationRequestResponse> = {},
): UpdateLocationRequestResponse {
  return {
    id: REQUEST_ID,
    requested_name: "Bole",
    requested_type: "district",
    parent_location_id: null,
    country_code: "ET",
    latitude: null,
    longitude: null,
    status: "pending",
    requested_by_user_id: USER_ID,
    created_at: new Date("2026-11-17T00:00:00.000Z"),
    updated_at: new Date("2026-11-17T00:02:00.000Z"),
    ...overrides,
  };
}

function buildParent(
  overrides: Partial<GetLocationSchema> = {},
): GetLocationSchema {
  return {
    id: PARENT_ID,
    name: "Ethiopia",
    type: "country",
    country_code: "ET",
    latitude: null,
    longitude: null,
    parent_location: null,
    ...overrides,
  };
}

describe("UpdateLocationRequestsService", () => {
  let service: UpdateLocationRequestsService;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let getLocationsService: jest.Mocked<GetLocationsService>;
  let getLocationRequestsRepository: jest.Mocked<GetLocationRequestsRepository>;
  let updateLocationRequestsRepository: jest.Mocked<UpdateLocationRequestsRepository>;
  let sequelize: { transaction: jest.MockedFunction<() => Promise<Transaction>> };
  let transaction: Transaction;
  let commitMock: jest.MockedFunction<() => Promise<void>>;
  let rollbackMock: jest.MockedFunction<() => Promise<void>>;

  beforeEach(() => {
    commitMock = jest.fn<() => Promise<void>>();
    commitMock.mockResolvedValue(undefined);
    rollbackMock = jest.fn<() => Promise<void>>();
    rollbackMock.mockResolvedValue(undefined);

    transaction = {
      commit: commitMock,
      rollback: rollbackMock,
    } as unknown as Transaction;

    const transactionMock = jest.fn<() => Promise<Transaction>>();
    transactionMock.mockResolvedValue(transaction);
    sequelize = { transaction: transactionMock };

    getPermissionService = {
      getPermission: jest.fn(),
    } as unknown as jest.Mocked<GetPermissionService>;
    getLocationsService = {
      getOneLocation: jest.fn(),
    } as unknown as jest.Mocked<GetLocationsService>;
    getLocationRequestsRepository = {
      getOneLocationRequest: jest.fn(),
    } as unknown as jest.Mocked<GetLocationRequestsRepository>;
    updateLocationRequestsRepository = {
      updateLocationRequest: jest.fn(),
    } as unknown as jest.Mocked<UpdateLocationRequestsRepository>;

    service = new UpdateLocationRequestsService(
      getPermissionService,
      getLocationsService,
      getLocationRequestsRepository,
      updateLocationRequestsRepository,
      sequelize as unknown as Sequelize,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("checks location_request.update first and allows an admin update", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting(),
    );
    updateLocationRequestsRepository.updateLocationRequest.mockResolvedValue(
      buildUpdated({ status: "confirmed" }),
    );

    const result = await service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload({ status: "confirmed" }),
    );

    expect(result.status).toBe("confirmed");
    expect(getPermissionService.getPermission).toHaveBeenCalledWith(
      USER_ID,
      "location_request.update",
    );
    expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
  });

  it("throws ForbiddenError when update permission is denied before any database work", async () => {
    getPermissionService.getPermission.mockResolvedValue(false);

    const promise = service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload(),
    );

    await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
    expect(sequelize.transaction).not.toHaveBeenCalled();
    expect(
      getLocationRequestsRepository.getOneLocationRequest,
    ).not.toHaveBeenCalled();
  });

  it("allows a self update when update_self is granted", async () => {
    getPermissionService.getPermission.mockImplementation(
      async (_userId, permission) =>
        permission === "location_request.update_self",
    );
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting(),
    );
    updateLocationRequestsRepository.updateLocationRequest.mockResolvedValue(
      buildUpdated(),
    );

    const result = await service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload(),
    );

    expect(result.id).toBe(REQUEST_ID);
    expect(getPermissionService.getPermission).toHaveBeenCalledWith(
      USER_ID,
      "location_request.update_self",
    );
  });

  it("throws ForbiddenError when update_self is denied", async () => {
    getPermissionService.getPermission.mockResolvedValue(false);

    const promise = service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload(),
    );

    await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
    expect(
      updateLocationRequestsRepository.updateLocationRequest,
    ).not.toHaveBeenCalled();
  });

  it("forbids a regular user from changing status before opening a transaction", async () => {
    getPermissionService.getPermission.mockImplementation(
      async (_userId, permission) =>
        permission === "location_request.update_self",
    );

    const promise = service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload({ status: "confirmed" }),
    );

    await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
    expect(sequelize.transaction).not.toHaveBeenCalled();
    expect(
      getLocationRequestsRepository.getOneLocationRequest,
    ).not.toHaveBeenCalled();
  });

  it("verifies ownership before updating and uses one transaction for both", async () => {
    getPermissionService.getPermission.mockImplementation(
      async (_userId, permission) =>
        permission === "location_request.update_self",
    );
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting(),
    );
    updateLocationRequestsRepository.updateLocationRequest.mockResolvedValue(
      buildUpdated(),
    );

    await service.updateLocationRequest(USER_ID, REQUEST_ID, buildPayload());

    const getMock = getLocationRequestsRepository.getOneLocationRequest;
    const updateMock = updateLocationRequestsRepository.updateLocationRequest;
    expect(getMock.mock.invocationCallOrder[0]).toBeLessThan(
      updateMock.mock.invocationCallOrder[0],
    );
    expect(getMock).toHaveBeenCalledWith(REQUEST_ID, transaction);
    expect(updateMock).toHaveBeenCalledWith(
      REQUEST_ID,
      buildPayload(),
      transaction,
    );
  });

  it("rejects updating another user's request", async () => {
    getPermissionService.getPermission.mockImplementation(
      async (_userId, permission) =>
        permission === "location_request.update_self",
    );
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting({ requested_by_user_id: OTHER_USER_ID }),
    );

    const promise = service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload(),
    );

    await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
    expect(
      updateLocationRequestsRepository.updateLocationRequest,
    ).not.toHaveBeenCalled();
    expect(rollbackMock).toHaveBeenCalledTimes(1);
  });

  it("rejects a request with no owner for self updates", async () => {
    getPermissionService.getPermission.mockImplementation(
      async (_userId, permission) =>
        permission === "location_request.update_self",
    );
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting({ requested_by_user_id: null }),
    );

    const promise = service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload(),
    );

    await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("throws NotFound when the existing request is missing", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(null);

    const promise = service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload(),
    );

    await expect(promise).rejects.toBeInstanceOf(LocationRequestNotFoundError);
    expect(
      updateLocationRequestsRepository.updateLocationRequest,
    ).not.toHaveBeenCalled();
  });

  it("passes only the supplied update attributes to the repository", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting(),
    );
    updateLocationRequestsRepository.updateLocationRequest.mockResolvedValue(
      buildUpdated({ country_code: "KE" }),
    );
    const payload = buildPayload({ country_code: "KE" });

    await service.updateLocationRequest(USER_ID, REQUEST_ID, payload);

    expect(
      updateLocationRequestsRepository.updateLocationRequest,
    ).toHaveBeenCalledWith(REQUEST_ID, payload, transaction);
  });

  it("validates an existing parent against the submitted country code", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting(),
    );
    getLocationsService.getOneLocation.mockResolvedValue(buildParent());
    updateLocationRequestsRepository.updateLocationRequest.mockResolvedValue(
      buildUpdated({ parent_location_id: PARENT_ID }),
    );

    await service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload({ parent_location_id: PARENT_ID, country_code: "ET" }),
    );

    expect(getLocationsService.getOneLocation).toHaveBeenCalledWith(
      PARENT_ID,
      transaction,
    );
    expect(
      updateLocationRequestsRepository.updateLocationRequest,
    ).toHaveBeenCalledTimes(1);
  });

  it("throws NotFound when the parent location does not exist", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting(),
    );
    getLocationsService.getOneLocation.mockResolvedValue(null);

    const promise = service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload({ parent_location_id: PARENT_ID }),
    );

    await expect(promise).rejects.toBeInstanceOf(LocationNotFoundError);
    expect(
      updateLocationRequestsRepository.updateLocationRequest,
    ).not.toHaveBeenCalled();
  });

  it("throws the country-code mismatch error for a mismatched parent", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting(),
    );
    getLocationsService.getOneLocation.mockResolvedValue(
      buildParent({ country_code: "KE" }),
    );

    const promise = service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload({ parent_location_id: PARENT_ID }),
    );

    await expect(promise).rejects.toBeInstanceOf(
      LocationCountryCodeMismatchError,
    );
    expect(
      updateLocationRequestsRepository.updateLocationRequest,
    ).not.toHaveBeenCalled();
  });

  it("uses the existing country code when the payload omits it", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting({ country_code: "ET" }),
    );
    getLocationsService.getOneLocation.mockResolvedValue(buildParent());
    updateLocationRequestsRepository.updateLocationRequest.mockResolvedValue(
      buildUpdated({ parent_location_id: PARENT_ID }),
    );

    await service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload({ parent_location_id: PARENT_ID }),
    );

    expect(
      updateLocationRequestsRepository.updateLocationRequest,
    ).toHaveBeenCalledTimes(1);
  });

  it("skips parent validation when the parent is explicitly cleared", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting(),
    );
    updateLocationRequestsRepository.updateLocationRequest.mockResolvedValue(
      buildUpdated({ parent_location_id: null }),
    );

    await service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload({ parent_location_id: null }),
    );

    expect(getLocationsService.getOneLocation).not.toHaveBeenCalled();
  });

  it("creates and commits an owned transaction on success", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting(),
    );
    updateLocationRequestsRepository.updateLocationRequest.mockResolvedValue(
      buildUpdated(),
    );

    await service.updateLocationRequest(USER_ID, REQUEST_ID, buildPayload());

    expect(sequelize.transaction).toHaveBeenCalledTimes(1);
    expect(commitMock).toHaveBeenCalledTimes(1);
    expect(rollbackMock).not.toHaveBeenCalled();
  });

  it("rolls back an owned transaction when authentication fails", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting(),
    );
    const databaseError = new Error("update failed");
    updateLocationRequestsRepository.updateLocationRequest.mockRejectedValue(
      databaseError,
    );

    const promise = service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload(),
    );

    await expect(promise).rejects.toBeInstanceOf(LocationRequestUpdateError);
    expect(rollbackMock).toHaveBeenCalledTimes(1);
    expect(commitMock).not.toHaveBeenCalled();
  });

  it("reuses an external transaction without committing or rolling it back", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting(),
    );
    updateLocationRequestsRepository.updateLocationRequest.mockResolvedValue(
      buildUpdated(),
    );

    await service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload(),
      transaction,
    );

    expect(sequelize.transaction).not.toHaveBeenCalled();
    expect(
      getLocationRequestsRepository.getOneLocationRequest,
    ).toHaveBeenCalledWith(REQUEST_ID, transaction);
    expect(
      updateLocationRequestsRepository.updateLocationRequest,
    ).toHaveBeenCalledWith(expect.anything(), expect.anything(), transaction);
    expect(commitMock).not.toHaveBeenCalled();
    expect(rollbackMock).not.toHaveBeenCalled();
  });

  it("does not roll back an external transaction when the update fails", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting(),
    );
    updateLocationRequestsRepository.updateLocationRequest.mockRejectedValue(
      new Error("update failed"),
    );

    const promise = service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload(),
      transaction,
    );

    await expect(promise).rejects.toBeInstanceOf(LocationRequestUpdateError);
    expect(commitMock).not.toHaveBeenCalled();
    expect(rollbackMock).not.toHaveBeenCalled();
  });

  it("throws NotFound when the repository reports no updated row", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting(),
    );
    updateLocationRequestsRepository.updateLocationRequest.mockResolvedValue(
      null,
    );

    const promise = service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload(),
    );

    await expect(promise).rejects.toBeInstanceOf(LocationRequestNotFoundError);
    expect(commitMock).not.toHaveBeenCalled();
  });

  it("wraps repository database errors with the original cause", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationRequestsRepository.getOneLocationRequest.mockResolvedValue(
      buildExisting(),
    );
    const databaseError = new Error("update failed");
    updateLocationRequestsRepository.updateLocationRequest.mockRejectedValue(
      databaseError,
    );

    const promise = service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload(),
    );

    await expect(promise).rejects.toMatchObject({
      code: "LOCATION_REQUEST_UPDATE_FAILED",
      cause: databaseError,
    });
  });

  it("preserves existing application errors", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    const applicationError = new ApplicationError("already failed", {
      statusCode: 400,
      code: "EXISTING",
    });
    getLocationRequestsRepository.getOneLocationRequest.mockRejectedValue(
      applicationError,
    );

    const promise = service.updateLocationRequest(
      USER_ID,
      REQUEST_ID,
      buildPayload(),
    );

    await expect(promise).rejects.toBe(applicationError);
  });
});
