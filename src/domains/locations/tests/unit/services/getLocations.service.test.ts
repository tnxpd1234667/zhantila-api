import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Transaction } from "sequelize";
import { LocationReadError } from "../../../../../../src/domains/locations/errors/location.errors";
import { GetLocationsRepository } from "../../../../../../src/domains/locations/repositories/getLocations.repository";
import type {
  GetHierarchicalLocationSchema,
  GetLocationSchema,
} from "../../../../../../src/domains/locations/response-schemas/getLocations.schema";
import { GetLocationsService } from "../../../../../../src/domains/locations/services/getLocations.service";
import type { GetAllLocationsParams } from "../../../../../../src/domains/locations/types/getLocations.type";
import { ApplicationError } from "../../../../../../src/cross-cutting/error_handling/application-error";

const COUNTRY_ID = "10000000-0000-4000-8000-000000000001";

function buildParams(
  overrides: Partial<GetAllLocationsParams> = {},
): GetAllLocationsParams {
  return {
    limit: 10,
    page: 1,
    order: "desc",
    ...overrides,
  };
}

function buildHierarchicalLocation(
  overrides: Partial<GetHierarchicalLocationSchema> = {},
): GetHierarchicalLocationSchema {
  return {
    id: COUNTRY_ID,
    name: "Ethiopia",
    type: "country",
    country_code: "ET",
    latitude: null,
    longitude: null,
    child_locations: [],
    ...overrides,
  };
}

function buildLocation(
  overrides: Partial<GetLocationSchema> = {},
): GetLocationSchema {
  return {
    id: COUNTRY_ID,
    name: "Ethiopia",
    type: "country",
    country_code: "ET",
    latitude: null,
    longitude: null,
    parent_location: null,
    ...overrides,
  };
}

describe("GetLocationsService", () => {
  let getLocationsService: GetLocationsService;
  let getLocationsRepository: jest.Mocked<GetLocationsRepository>;
  let transaction: Transaction;

  beforeEach(() => {
    transaction = { id: "transaction" } as unknown as Transaction;

    getLocationsRepository = {
      getAllLocations: jest.fn(),
      getOneLocation: jest.fn(),
      getLocationsByIds: jest.fn(),
    } as unknown as jest.Mocked<GetLocationsRepository>;

    getLocationsService = new GetLocationsService(getLocationsRepository);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("getAllLocations", () => {
    it("calls the repository with the supplied payload", async () => {
      const params = buildParams({
        limit: 25,
        page: 2,
        order: "asc",
        search: "Addis",
        type: "district",
        parentLocationId: COUNTRY_ID,
        countryCode: "ET",
      });
      const response = {
        data: [buildHierarchicalLocation()],
        meta: { page: 2, limit: 25, total: 1 },
      };
      getLocationsRepository.getAllLocations.mockResolvedValue(response);

      const result = await getLocationsService.getAllLocations(params);

      expect(result).toBe(response);
      expect(getLocationsRepository.getAllLocations).toHaveBeenCalledTimes(1);
      expect(getLocationsRepository.getAllLocations).toHaveBeenCalledWith(
        params,
        undefined,
      );
    });

    it("passes the supplied transaction", async () => {
      const params = buildParams();
      const response = { data: [], meta: { page: 1, limit: 10, total: 0 } };
      getLocationsRepository.getAllLocations.mockResolvedValue(response);

      await getLocationsService.getAllLocations(params, transaction);

      expect(getLocationsRepository.getAllLocations).toHaveBeenCalledWith(
        params,
        transaction,
      );
    });

    it("does not pass a transaction when none is supplied", async () => {
      const params = buildParams();
      getLocationsRepository.getAllLocations.mockResolvedValue({
        data: [],
        meta: { page: 1, limit: 10, total: 0 },
      });

      await getLocationsService.getAllLocations(params);

      expect(getLocationsRepository.getAllLocations).toHaveBeenCalledWith(
        params,
        undefined,
      );
    });

    it("returns the repository result unchanged", async () => {
      const response = {
        data: [buildHierarchicalLocation()],
        meta: { page: 1, limit: 10, total: 1 },
      };
      getLocationsRepository.getAllLocations.mockResolvedValue(response);

      const result = await getLocationsService.getAllLocations(buildParams());

      expect(result).toBe(response);
    });

    it("wraps repository errors in LocationReadError and preserves the cause", async () => {
      const databaseError = new Error("select failed");
      getLocationsRepository.getAllLocations.mockRejectedValue(databaseError);

      const promise = getLocationsService.getAllLocations(buildParams());

      await expect(promise).rejects.toBeInstanceOf(LocationReadError);
      await expect(promise).rejects.toMatchObject({
        code: "LOCATION_READ_FAILED",
        cause: databaseError,
      });
    });

    it("preserves existing application errors", async () => {
      const applicationError = new ApplicationError("already failed", {
        statusCode: 400,
        code: "EXISTING",
      });
      getLocationsRepository.getAllLocations.mockRejectedValue(
        applicationError,
      );

      const promise = getLocationsService.getAllLocations(buildParams());

      await expect(promise).rejects.toBe(applicationError);
    });

    it("does not require permissions or authentication", async () => {
      getLocationsRepository.getAllLocations.mockResolvedValue({
        data: [],
        meta: { page: 1, limit: 10, total: 0 },
      });

      await getLocationsService.getAllLocations(buildParams());

      expect(getLocationsRepository.getAllLocations).toHaveBeenCalledTimes(1);
    });
  });

  describe("getOneLocation", () => {
    it("calls the repository with the supplied location id", async () => {
      const location = buildLocation();
      getLocationsRepository.getOneLocation.mockResolvedValue(location);

      const result = await getLocationsService.getOneLocation(COUNTRY_ID);

      expect(result).toBe(location);
      expect(getLocationsRepository.getOneLocation).toHaveBeenCalledTimes(1);
      expect(getLocationsRepository.getOneLocation).toHaveBeenCalledWith(
        COUNTRY_ID,
        undefined,
      );
    });

    it("passes the supplied transaction", async () => {
      getLocationsRepository.getOneLocation.mockResolvedValue(null);

      await getLocationsService.getOneLocation(COUNTRY_ID, transaction);

      expect(getLocationsRepository.getOneLocation).toHaveBeenCalledWith(
        COUNTRY_ID,
        transaction,
      );
    });

    it("does not pass a transaction when none is supplied", async () => {
      getLocationsRepository.getOneLocation.mockResolvedValue(null);

      await getLocationsService.getOneLocation(COUNTRY_ID);

      expect(getLocationsRepository.getOneLocation).toHaveBeenCalledWith(
        COUNTRY_ID,
        undefined,
      );
    });

    it("returns the repository result unchanged, including null", async () => {
      getLocationsRepository.getOneLocation.mockResolvedValue(null);

      const result = await getLocationsService.getOneLocation(COUNTRY_ID);

      expect(result).toBeNull();
    });

    it("wraps repository errors in LocationReadError and preserves the cause", async () => {
      const databaseError = new Error("select failed");
      getLocationsRepository.getOneLocation.mockRejectedValue(databaseError);

      const promise = getLocationsService.getOneLocation(COUNTRY_ID);

      await expect(promise).rejects.toBeInstanceOf(LocationReadError);
      await expect(promise).rejects.toMatchObject({
        code: "LOCATION_READ_FAILED",
        cause: databaseError,
      });
    });

    it("preserves existing application errors", async () => {
      const applicationError = new LocationReadError("existing");
      getLocationsRepository.getOneLocation.mockRejectedValue(
        applicationError,
      );

      const promise = getLocationsService.getOneLocation(COUNTRY_ID);

      await expect(promise).rejects.toBe(applicationError);
    });

    it("does not require permissions or authentication", async () => {
      getLocationsRepository.getOneLocation.mockResolvedValue(
        buildLocation(),
      );

      await getLocationsService.getOneLocation(COUNTRY_ID);

      expect(getLocationsRepository.getOneLocation).toHaveBeenCalledTimes(1);
    });
  });

  describe("getLocationsByIds", () => {
    it("delegates the ids to the repository without creating a transaction", async () => {
      const locations = [{ id: COUNTRY_ID, name: "Ethiopia" }];
      getLocationsRepository.getLocationsByIds.mockResolvedValue(
        locations as never,
      );

      const result = await getLocationsService.getLocationsByIds([COUNTRY_ID]);

      expect(result).toBe(locations);
      expect(getLocationsRepository.getLocationsByIds).toHaveBeenCalledWith(
        [COUNTRY_ID],
        undefined,
      );
    });

    it("delegates an empty id array to the repository", async () => {
      getLocationsRepository.getLocationsByIds.mockResolvedValue([]);

      const result = await getLocationsService.getLocationsByIds([]);

      expect(result).toEqual([]);
      expect(getLocationsRepository.getLocationsByIds).toHaveBeenCalledWith(
        [],
        undefined,
      );
    });

    it("passes the supplied transaction to the repository", async () => {
      getLocationsRepository.getLocationsByIds.mockResolvedValue([]);

      await getLocationsService.getLocationsByIds([COUNTRY_ID], transaction);

      expect(getLocationsRepository.getLocationsByIds).toHaveBeenCalledWith(
        [COUNTRY_ID],
        transaction,
      );
    });

    it("wraps repository errors in LocationReadError and preserves the cause", async () => {
      const databaseError = new Error("select failed");
      getLocationsRepository.getLocationsByIds.mockRejectedValue(databaseError);

      const promise = getLocationsService.getLocationsByIds([COUNTRY_ID]);

      await expect(promise).rejects.toBeInstanceOf(LocationReadError);
      await expect(promise).rejects.toMatchObject({
        code: "LOCATION_READ_FAILED",
        cause: databaseError,
      });
    });

    it("preserves existing application errors", async () => {
      const applicationError = new ApplicationError("already failed", {
        statusCode: 400,
        code: "EXISTING",
      });
      getLocationsRepository.getLocationsByIds.mockRejectedValue(
        applicationError,
      );

      const promise = getLocationsService.getLocationsByIds([COUNTRY_ID]);

      await expect(promise).rejects.toBe(applicationError);
    });
  });
});
