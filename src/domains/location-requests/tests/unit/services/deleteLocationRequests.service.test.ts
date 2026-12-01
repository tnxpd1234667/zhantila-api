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
  ForbiddenError,
  UnauthorizedError,
} from "../../../../../../src/domains/users/errors/user.errors";
import {
  LocationRequestDeletionError,
  LocationRequestNotFoundError,
} from "../../../../../../src/domains/location-requests/errors/locationRequest.errors";
import type { DeleteLocationRequestsRepository } from "../../../../../../src/domains/location-requests/repositories/deleteLocationRequests.repository";
import type { GetOneLocationRequestResponse } from "../../../../../../src/domains/location-requests/response-schemas/getLocationRequests.schema";
import { DeleteLocationRequestsService } from "../../../../../../src/domains/location-requests/services/deleteLocationRequests.service";
import type { GetLocationRequestsService } from "../../../../../../src/domains/location-requests/services/getLocationRequests.service";

const USER_ID = "20000000-0000-4000-8000-000000000001";
const OTHER_USER_ID = "20000000-0000-4000-8000-000000000002";
const LOCATION_REQUEST_ID = "30000000-0000-4000-8000-000000000001";

function buildResponse(
  overrides: Partial<GetOneLocationRequestResponse> = {},
): GetOneLocationRequestResponse {
  return {
    id: LOCATION_REQUEST_ID,
    requested_name: "Bole",
    requested_type: "district",
    parent_location: null,
    country_code: "ET",
    latitude: null,
    longitude: null,
    status: "pending",
    requested_by_user_id: USER_ID,
    requested_by_user: { id: USER_ID, display_name: "Abebe" },
    created_at: new Date("2026-11-17T00:00:00.000Z"),
    updated_at: new Date("2026-11-17T00:01:00.000Z"),
    ...overrides,
  };
}

describe("DeleteLocationRequestsService", () => {
  let service: DeleteLocationRequestsService;
  let getPermissionService: jest.Mocked<GetPermissionService>;
  let getLocationRequestsService: jest.Mocked<GetLocationRequestsService>;
  let deleteLocationRequestsRepository: jest.Mocked<DeleteLocationRequestsRepository>;
  let sequelize: {
    transaction: jest.MockedFunction<() => Promise<Transaction>>;
  };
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
      checkRoleHierarchy: jest.fn(),
    } as unknown as jest.Mocked<GetPermissionService>;
    getLocationRequestsService = {
      getOneLocationRequest: jest.fn(),
    } as unknown as jest.Mocked<GetLocationRequestsService>;
    deleteLocationRequestsRepository = {
      deleteLocationRequest: jest.fn(),
    } as unknown as jest.Mocked<DeleteLocationRequestsRepository>;

    service = new DeleteLocationRequestsService(
      getPermissionService,
      getLocationRequestsService,
      deleteLocationRequestsRepository,
      sequelize as unknown as Sequelize,
    );

    getPermissionService.getPermission.mockResolvedValue(true);
    getLocationRequestsService.getOneLocationRequest.mockResolvedValue(
      buildResponse(),
    );
    deleteLocationRequestsRepository.deleteLocationRequest.mockResolvedValue(
      true,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("permissions", () => {
    it("checks location_request.delete first and skips delete_self when granted", async () => {
      const result = await service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
      );

      expect(result).toBe(true);
      expect(getPermissionService.getPermission).toHaveBeenCalledTimes(1);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "location_request.delete",
      );
      expect(getLocationRequestsService.getOneLocationRequest).not.toHaveBeenCalled();
    });

    it("throws UnauthorizedError when userId is missing", async () => {
      const promise = service.deleteLocationRequest("", LOCATION_REQUEST_ID);

      await expect(promise).rejects.toBeInstanceOf(UnauthorizedError);
      expect(getPermissionService.getPermission).not.toHaveBeenCalled();
      expect(sequelize.transaction).not.toHaveBeenCalled();
    });

    it("enters the self-delete branch when delete is denied", async () => {
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permission) =>
          permission === "location_request.delete_self",
      );

      const result = await service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
      );

      expect(result).toBe(true);
      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
      expect(getLocationRequestsService.getOneLocationRequest).toHaveBeenCalledWith(
        USER_ID,
        LOCATION_REQUEST_ID,
        transaction,
      );
      expect(deleteLocationRequestsRepository.deleteLocationRequest).toHaveBeenCalledTimes(1);
    });

    it("allows a self deletion when delete_self is granted", async () => {
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permission) =>
          permission === "location_request.delete_self",
      );

      const result = await service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
      );

      expect(result).toBe(true);
      expect(getPermissionService.getPermission).toHaveBeenCalledWith(
        USER_ID,
        "location_request.delete_self",
      );
      expect(deleteLocationRequestsRepository.deleteLocationRequest).toHaveBeenCalledTimes(1);
    });

    it("throws ForbiddenError when delete_self is denied", async () => {
      getPermissionService.getPermission.mockResolvedValue(false);

      const promise = service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(deleteLocationRequestsRepository.deleteLocationRequest).not.toHaveBeenCalled();
      expect(rollbackMock).toHaveBeenCalledTimes(1);
    });
  });

  describe("ownership", () => {
    it("calls getOneLocationRequest with the user, request id, and active transaction when delete is denied", async () => {
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permission) =>
          permission === "location_request.delete_self",
      );

      await service.deleteLocationRequest(USER_ID, LOCATION_REQUEST_ID);

      expect(getLocationRequestsService.getOneLocationRequest).toHaveBeenCalledWith(
        USER_ID,
        LOCATION_REQUEST_ID,
        transaction,
      );
    });

    it("allows deletion when the request belongs to the authenticated user", async () => {
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permission) =>
          permission === "location_request.delete_self",
      );

      const result = await service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
      );

      expect(result).toBe(true);
      expect(deleteLocationRequestsRepository.deleteLocationRequest).toHaveBeenCalledWith(
        LOCATION_REQUEST_ID,
        transaction,
      );
    });

    it("throws ForbiddenError when the request belongs to another user", async () => {
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permission) =>
          permission === "location_request.delete_self",
      );
      getLocationRequestsService.getOneLocationRequest.mockResolvedValue(
        buildResponse({ requested_by_user_id: OTHER_USER_ID }),
      );

      const promise = service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(deleteLocationRequestsRepository.deleteLocationRequest).not.toHaveBeenCalled();
    });

    it("throws ForbiddenError when requested_by_user_id is missing", async () => {
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permission) =>
          permission === "location_request.delete_self",
      );
      getLocationRequestsService.getOneLocationRequest.mockResolvedValue(
        buildResponse({ requested_by_user_id: null }),
      );

      const promise = service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(ForbiddenError);
      expect(deleteLocationRequestsRepository.deleteLocationRequest).not.toHaveBeenCalled();
    });

    it("preserves NotFound from getOneLocationRequest", async () => {
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permission) =>
          permission === "location_request.delete_self",
      );
      const notFound = new LocationRequestNotFoundError();
      getLocationRequestsService.getOneLocationRequest.mockRejectedValue(
        notFound,
      );

      const promise = service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
      );

      await expect(promise).rejects.toBe(notFound);
      expect(deleteLocationRequestsRepository.deleteLocationRequest).not.toHaveBeenCalled();
    });

    it("preserves Forbidden from getOneLocationRequest", async () => {
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permission) =>
          permission === "location_request.delete_self",
      );
      const forbidden = new ForbiddenError();
      getLocationRequestsService.getOneLocationRequest.mockRejectedValue(
        forbidden,
      );

      const promise = service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
      );

      await expect(promise).rejects.toBe(forbidden);
    });

    it("preserves application errors from getOneLocationRequest", async () => {
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permission) =>
          permission === "location_request.delete_self",
      );
      const applicationError = new ApplicationError("lookup failed", {
        statusCode: 400,
        code: "LOOKUP_FAILED",
      });
      getLocationRequestsService.getOneLocationRequest.mockRejectedValue(
        applicationError,
      );

      const promise = service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
      );

      await expect(promise).rejects.toBe(applicationError);
    });

    it("wraps unexpected lookup errors with the original cause", async () => {
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permission) =>
          permission === "location_request.delete_self",
      );
      const lookupError = new Error("lookup failed");
      getLocationRequestsService.getOneLocationRequest.mockRejectedValue(
        lookupError,
      );

      const promise = service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
      );

      await expect(promise).rejects.toMatchObject({
        code: "LOCATION_REQUEST_DELETION_FAILED",
        cause: lookupError,
      });
    });
  });

  describe("deletion", () => {
    it("passes the request id and active transaction to the repository", async () => {
      await service.deleteLocationRequest(USER_ID, LOCATION_REQUEST_ID);

      expect(
        deleteLocationRequestsRepository.deleteLocationRequest,
      ).toHaveBeenCalledWith(LOCATION_REQUEST_ID, transaction);
    });

    it("returns true unchanged when a row is deleted", async () => {
      deleteLocationRequestsRepository.deleteLocationRequest.mockResolvedValue(
        true,
      );

      const result = await service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
      );

      expect(result).toBe(true);
    });

    it("returns false unchanged when no row is deleted", async () => {
      deleteLocationRequestsRepository.deleteLocationRequest.mockResolvedValue(
        false,
      );

      const result = await service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
      );

      expect(result).toBe(false);
      expect(commitMock).toHaveBeenCalledTimes(1);
    });

    it("wraps repository database errors with the original cause", async () => {
      const databaseError = new Error("delete failed");
      deleteLocationRequestsRepository.deleteLocationRequest.mockRejectedValue(
        databaseError,
      );

      const promise = service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
      );

      await expect(promise).rejects.toBeInstanceOf(LocationRequestDeletionError);
      await expect(promise).rejects.toMatchObject({ cause: databaseError });
    });

    it("preserves existing application errors from the repository", async () => {
      const applicationError = new ApplicationError("delete failed", {
        statusCode: 400,
        code: "DELETE_FAILED",
      });
      deleteLocationRequestsRepository.deleteLocationRequest.mockRejectedValue(
        applicationError,
      );

      const promise = service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
      );

      await expect(promise).rejects.toBe(applicationError);
    });
  });

  describe("transaction ownership", () => {
    it("creates an owned transaction when none is supplied", async () => {
      await service.deleteLocationRequest(USER_ID, LOCATION_REQUEST_ID);

      expect(sequelize.transaction).toHaveBeenCalledTimes(1);
    });

    it("reuses an external transaction without creating another", async () => {
      await service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
        transaction,
      );

      expect(sequelize.transaction).not.toHaveBeenCalled();
      expect(
        deleteLocationRequestsRepository.deleteLocationRequest,
      ).toHaveBeenCalledWith(LOCATION_REQUEST_ID, transaction);
    });

    it("commits an owned transaction after successful deletion", async () => {
      await service.deleteLocationRequest(USER_ID, LOCATION_REQUEST_ID);

      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("commits an owned transaction when the repository returns false", async () => {
      deleteLocationRequestsRepository.deleteLocationRequest.mockResolvedValue(
        false,
      );

      await service.deleteLocationRequest(USER_ID, LOCATION_REQUEST_ID);

      expect(commitMock).toHaveBeenCalledTimes(1);
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("rolls back an owned transaction when lookup fails", async () => {
      getPermissionService.getPermission.mockImplementation(
        async (_userId, permission) =>
          permission === "location_request.delete_self",
      );
      getLocationRequestsService.getOneLocationRequest.mockRejectedValue(
        new Error("lookup failed"),
      );

      await expect(
        service.deleteLocationRequest(USER_ID, LOCATION_REQUEST_ID),
      ).rejects.toBeInstanceOf(LocationRequestDeletionError);

      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("rolls back an owned transaction when repository deletion fails", async () => {
      deleteLocationRequestsRepository.deleteLocationRequest.mockRejectedValue(
        new Error("delete failed"),
      );

      await expect(
        service.deleteLocationRequest(USER_ID, LOCATION_REQUEST_ID),
      ).rejects.toBeInstanceOf(LocationRequestDeletionError);

      expect(rollbackMock).toHaveBeenCalledTimes(1);
      expect(commitMock).not.toHaveBeenCalled();
    });

    it("never commits or rolls back an external transaction on success", async () => {
      await service.deleteLocationRequest(
        USER_ID,
        LOCATION_REQUEST_ID,
        transaction,
      );

      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });

    it("never commits or rolls back an external transaction on failure", async () => {
      deleteLocationRequestsRepository.deleteLocationRequest.mockRejectedValue(
        new Error("delete failed"),
      );

      await expect(
        service.deleteLocationRequest(
          USER_ID,
          LOCATION_REQUEST_ID,
          transaction,
        ),
      ).rejects.toBeInstanceOf(LocationRequestDeletionError);

      expect(commitMock).not.toHaveBeenCalled();
      expect(rollbackMock).not.toHaveBeenCalled();
    });
  });
});
