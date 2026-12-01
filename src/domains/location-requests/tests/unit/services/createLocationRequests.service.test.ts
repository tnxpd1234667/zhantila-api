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
import { LocationRequestCreationError } from "../../../../../../src/domains/location-requests/errors/locationRequest.errors";
import type { CreateLocationRequestsRepository } from "../../../../../../src/domains/location-requests/repositories/createLocationRequests.repository";
import type { CreateLocationRequest } from "../../../../../../src/domains/location-requests/request-schemas/createLocationRequests.schema";
import type { CreateLocationRequestsResponse } from "../../../../../../src/domains/location-requests/response-schemas/createLocationRequests.schema";
import { CreateLocationRequestsService } from "../../../../../../src/domains/location-requests/services/createLocationRequests.service";

const USER_ID = "20000000-0000-4000-8000-000000000001";
const PARENT_ID = "10000000-0000-4000-8000-000000000002";
const REQUEST_ID = "30000000-0000-4000-8000-000000000001";

function buildPayload(
  overrides: Partial<CreateLocationRequest> = {},
): CreateLocationRequest {
  return {
    requested_name: "Bole",
    requested_type: "district",
    country_code: "ET",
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

function buildCreated(
  overrides: Partial<CreateLocationRequestsResponse> = {},
): CreateLocationRequestsResponse {
  return {
    id: REQUEST_ID,
    requested_name: "Bole",
    requested_type: "district",
    parent_location: null,
    country_code: "ET",
    latitude: null,
    longitude: null,
    status: "pending",
    requested_by_user: USER_ID,
    ...overrides,
  };
}

describe("CreateLocationRequestsService", () => {
  let service: CreateLocationRequestsService;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let getLocationsService: jest.Mocked<GetLocationsService>;
  let repository: jest.Mocked<CreateLocationRequestsRepository>;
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
      getLocationsByIds: jest.fn(),
    } as unknown as jest.Mocked<GetLocationsService>;
    repository = {
      createLocationRequest: jest.fn(),
    } as unknown as jest.Mocked<CreateLocationRequestsRepository>;

    service = new CreateLocationRequestsService(
      getPermissionService,
      getLocationsService,
      repository,
      sequelize as unknown as Sequelize,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("grants creation when location_request.create is allowed", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    repository.createLocationRequest.mockResolvedValue(buildCreated());

    const result = await service.createLocationRequest(USER_ID, buildPayload());

    expect(result).toEqual(buildCreated());
    expect(getPermissionService.getPermission).toHaveBeenCalledWith(
      USER_ID,
      "location_request.create",
    );
  });

  it("throws ForbiddenError and does not touch the repository when permission is denied", async () => {
    getPermissionService.getPermission.mockResolvedValue(false);

    const promise = service.createLocationRequest(USER_ID, buildPayload());

    await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
    expect(repository.createLocationRequest).not.toHaveBeenCalled();
    expect(sequelize.transaction).not.toHaveBeenCalled();
  });

  it("creates a request without a parent when parent_location_id is omitted", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    repository.createLocationRequest.mockResolvedValue(buildCreated());

    await service.createLocationRequest(USER_ID, buildPayload());

    expect(getLocationsService.getOneLocation).not.toHaveBeenCalled();
    expect(repository.createLocationRequest).toHaveBeenCalledWith(
      expect.objectContaining({ parent_location_id: undefined }),
      transaction,
    );
  });

  it("validates an existing parent and matching country codes", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationsService.getOneLocation.mockResolvedValue(buildParent());
    repository.createLocationRequest.mockResolvedValue(
      buildCreated({ parent_location: PARENT_ID }),
    );

    await service.createLocationRequest(
      USER_ID,
      buildPayload({ parent_location_id: PARENT_ID }),
    );

    expect(getLocationsService.getOneLocation).toHaveBeenCalledWith(
      PARENT_ID,
      transaction,
    );
    expect(repository.createLocationRequest).toHaveBeenCalledWith(
      expect.objectContaining({ parent_location_id: PARENT_ID }),
      transaction,
    );
  });

  it("throws NotFound when the parent location does not exist", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationsService.getOneLocation.mockResolvedValue(null);

    const promise = service.createLocationRequest(
      USER_ID,
      buildPayload({ parent_location_id: PARENT_ID }),
    );

    await expect(promise).rejects.toBeInstanceOf(LocationNotFoundError);
    expect(repository.createLocationRequest).not.toHaveBeenCalled();
    expect(rollbackMock).toHaveBeenCalledTimes(1);
  });

  it("throws the country-code mismatch error when codes differ", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationsService.getOneLocation.mockResolvedValue(
      buildParent({ country_code: "KE" }),
    );

    const promise = service.createLocationRequest(
      USER_ID,
      buildPayload({ parent_location_id: PARENT_ID }),
    );

    await expect(promise).rejects.toBeInstanceOf(
      LocationCountryCodeMismatchError,
    );
    expect(repository.createLocationRequest).not.toHaveBeenCalled();
    expect(rollbackMock).toHaveBeenCalledTimes(1);
  });

  it("assigns the authenticated user id and pending status", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    repository.createLocationRequest.mockResolvedValue(buildCreated());

    await service.createLocationRequest(USER_ID, buildPayload());

    expect(repository.createLocationRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        requested_by_user_id: USER_ID,
        status: "pending",
        requested_name: "Bole",
        requested_type: "district",
        country_code: "ET",
      }),
      transaction,
    );
  });

  it("creates and commits an owned transaction on success", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    repository.createLocationRequest.mockResolvedValue(buildCreated());

    await service.createLocationRequest(USER_ID, buildPayload());

    expect(sequelize.transaction).toHaveBeenCalledTimes(1);
    expect(commitMock).toHaveBeenCalledTimes(1);
    expect(rollbackMock).not.toHaveBeenCalled();
  });

  it("rolls back an owned transaction on failure", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    const databaseError = new Error("insert failed");
    repository.createLocationRequest.mockRejectedValue(databaseError);

    const promise = service.createLocationRequest(USER_ID, buildPayload());

    await expect(promise).rejects.toBeInstanceOf(LocationRequestCreationError);
    expect(rollbackMock).toHaveBeenCalledTimes(1);
    expect(commitMock).not.toHaveBeenCalled();
  });

  it("reuses an external transaction without committing or rolling it back", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationsService.getOneLocation.mockResolvedValue(buildParent());
    repository.createLocationRequest.mockResolvedValue(buildCreated());

    await service.createLocationRequest(
      USER_ID,
      buildPayload({ parent_location_id: PARENT_ID }),
      transaction,
    );

    expect(sequelize.transaction).not.toHaveBeenCalled();
    expect(getLocationsService.getOneLocation).toHaveBeenCalledWith(
      PARENT_ID,
      transaction,
    );
    expect(repository.createLocationRequest).toHaveBeenCalledWith(
      expect.anything(),
      transaction,
    );
    expect(commitMock).not.toHaveBeenCalled();
    expect(rollbackMock).not.toHaveBeenCalled();
  });

  it("never commits or rolls back an external transaction on error", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    repository.createLocationRequest.mockRejectedValue(new Error("failed"));

    const promise = service.createLocationRequest(
      USER_ID,
      buildPayload(),
      transaction,
    );

    await expect(promise).rejects.toBeInstanceOf(LocationRequestCreationError);
    expect(commitMock).not.toHaveBeenCalled();
    expect(rollbackMock).not.toHaveBeenCalled();
  });

  it("wraps repository database errors with the original cause", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    const databaseError = new Error("insert failed");
    repository.createLocationRequest.mockRejectedValue(databaseError);

    const promise = service.createLocationRequest(USER_ID, buildPayload());

    await expect(promise).rejects.toMatchObject({
      code: "LOCATION_REQUEST_CREATION_FAILED",
      cause: databaseError,
    });
  });

  it("preserves existing application errors", async () => {
    getPermissionService.getPermission.mockResolvedValue(true);
    const applicationError = new ApplicationError("existing failure", {
      statusCode: 400,
      code: "EXISTING",
    });
    repository.createLocationRequest.mockRejectedValue(applicationError);

    const promise = service.createLocationRequest(USER_ID, buildPayload());

    await expect(promise).rejects.toBe(applicationError);
  });
});
