import {
  describe,
  it,
  expect,
  jest,
  beforeEach,
  afterEach,
} from "@jest/globals";
import type { Sequelize } from "sequelize-typescript";
import { Op, type Transaction } from "sequelize";
import { Locations } from "../../../../../../src/Infrastructure/postgres-sequelize/models/Locations";
import { GetLocationsRepository } from "../../../../../../src/domains/locations/repositories/getLocations.repository";
import type { GetAllLocationsParams } from "../../../../../../src/domains/locations/types/getLocations.type";

const COUNTRY_ID = "10000000-0000-4000-8000-000000000001";
const DISTRICT_ID = "10000000-0000-4000-8000-000000000002";
const NEIGHBORHOOD_ID = "10000000-0000-4000-8000-000000000003";
const OTHER_ROOT_ID = "20000000-0000-4000-8000-000000000001";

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

function buildTreeRow(
  overrides: Partial<{
    id: string;
    name: string;
    type: string;
    parent_location_id: string | null;
    country_code: string;
    latitude: string | number | null;
    longitude: string | number | null;
    root_id: string;
  }> = {},
) {
  return {
    id: COUNTRY_ID,
    name: "Ethiopia",
    type: "country",
    parent_location_id: null,
    country_code: "ET",
    latitude: null,
    longitude: null,
    root_id: COUNTRY_ID,
    ...overrides,
  };
}

describe("GetLocationsRepository", () => {
  let getLocationsRepository: GetLocationsRepository;
  let queryMock: jest.Mock<(...args: unknown[]) => Promise<unknown>>;
  let transaction: Transaction;

  beforeEach(() => {
    queryMock = jest.fn();
    getLocationsRepository = new GetLocationsRepository({
      query: queryMock,
    } as unknown as Sequelize);
    transaction = { id: "transaction" } as unknown as Transaction;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("getAllLocations", () => {
    it("retrieves root locations when parent_location_id is omitted", async () => {
      queryMock
        .mockResolvedValueOnce([{ total: 1 }])
        .mockResolvedValueOnce([buildTreeRow()]);

      const result = await getLocationsRepository.getAllLocations(
        buildParams(),
      );

      expect(queryMock).toHaveBeenCalledTimes(2);
      expect(queryMock.mock.calls[0][0]).toContain(
        "l.parent_location_id IS NULL",
      );
      expect(queryMock.mock.calls[0][1]).toMatchObject({
        replacements: { limit: 10, offset: 0 },
        transaction: undefined,
      });
      expect(result).toEqual({
        data: [
          {
            id: COUNTRY_ID,
            name: "Ethiopia",
            type: "country",
            country_code: "ET",
            latitude: null,
            longitude: null,
            child_locations: [],
          },
        ],
        meta: { page: 1, limit: 10, total: 1 },
      });
    });

    it("builds nested child_locations for multiple hierarchy levels", async () => {
      queryMock.mockResolvedValueOnce([{ total: 1 }]).mockResolvedValueOnce([
        buildTreeRow(),
        buildTreeRow({
          id: DISTRICT_ID,
          name: "Addis Ababa",
          type: "district",
          parent_location_id: COUNTRY_ID,
        }),
        buildTreeRow({
          id: NEIGHBORHOOD_ID,
          name: "Bole",
          type: "neighborhood",
          parent_location_id: DISTRICT_ID,
        }),
      ]);

      const result = await getLocationsRepository.getAllLocations(
        buildParams(),
      );

      expect(result.data).toHaveLength(1);
      expect(result.data[0].name).toBe("Ethiopia");
      expect(result.data[0].child_locations).toHaveLength(1);
      expect(result.data[0].child_locations[0].name).toBe("Addis Ababa");
      expect(
        result.data[0].child_locations[0].child_locations[0],
      ).toMatchObject({
        id: NEIGHBORHOOD_ID,
        name: "Bole",
        type: "neighborhood",
        child_locations: [],
      });
    });

    it("maps multiple children to the correct parent", async () => {
      queryMock.mockResolvedValueOnce([{ total: 1 }]).mockResolvedValueOnce([
        buildTreeRow(),
        buildTreeRow({
          id: DISTRICT_ID,
          name: "Addis Ababa",
          type: "district",
          parent_location_id: COUNTRY_ID,
        }),
        buildTreeRow({
          id: NEIGHBORHOOD_ID,
          name: "Bole",
          type: "neighborhood",
          parent_location_id: DISTRICT_ID,
        }),
        buildTreeRow({
          id: "10000000-0000-4000-8000-000000000004",
          name: "Kazanchis",
          type: "neighborhood",
          parent_location_id: DISTRICT_ID,
        }),
      ]);

      const result = await getLocationsRepository.getAllLocations(
        buildParams(),
      );

      const district = result.data[0].child_locations[0];
      expect(district.child_locations.map((child) => child.name)).toEqual([
        "Bole",
        "Kazanchis",
      ]);
    });

    it("starts from the supplied parent and includes it as the root", async () => {
      queryMock
        .mockResolvedValueOnce([{ total: 1 }])
        .mockResolvedValueOnce([
          buildTreeRow({
            id: DISTRICT_ID,
            name: "Addis Ababa",
            type: "district",
            parent_location_id: COUNTRY_ID,
            root_id: DISTRICT_ID,
          }),
          buildTreeRow({
            id: NEIGHBORHOOD_ID,
            name: "Bole",
            type: "neighborhood",
            parent_location_id: DISTRICT_ID,
            root_id: DISTRICT_ID,
          }),
        ]);

      const result = await getLocationsRepository.getAllLocations(
        buildParams({ parentLocationId: DISTRICT_ID }),
      );

      expect(queryMock.mock.calls[0][0]).toContain("l.id = :parentLocationId");
      expect(queryMock.mock.calls[0][1]).toMatchObject({
        replacements: expect.objectContaining({
          parentLocationId: DISTRICT_ID,
        }),
      });
      expect(result.data).toHaveLength(1);
      expect(result.data[0].id).toBe(DISTRICT_ID);
      expect(result.data[0].child_locations[0].id).toBe(NEIGHBORHOOD_ID);
    });

    it("does not traverse above the supplied parent", async () => {
      queryMock
        .mockResolvedValueOnce([{ total: 1 }])
        .mockResolvedValueOnce([
          buildTreeRow({
            id: DISTRICT_ID,
            name: "Addis Ababa",
            type: "district",
            parent_location_id: null,
            root_id: DISTRICT_ID,
          }),
        ]);

      const result = await getLocationsRepository.getAllLocations(
        buildParams({ parentLocationId: DISTRICT_ID }),
      );

      expect(result.data).toHaveLength(1);
      expect(result.data[0].id).toBe(DISTRICT_ID);
      expect(queryMock.mock.calls[0][0]).not.toContain(
        "l.parent_location_id IS NULL\n",
      );
    });

    it("searches by name only", async () => {
      queryMock.mockResolvedValueOnce([{ total: 1 }]).mockResolvedValueOnce([
        buildTreeRow({
          id: DISTRICT_ID,
          name: "Addis Ababa",
          type: "district",
          parent_location_id: COUNTRY_ID,
          root_id: COUNTRY_ID,
        }),
      ]);

      await getLocationsRepository.getAllLocations(
        buildParams({ search: "Addis" }),
      );

      const [sql, options] = queryMock.mock.calls[0];
      expect(sql).toContain("location_tree.name ILIKE :search");
      expect(sql).not.toContain("location_tree.latitude");
      expect(sql).not.toContain("location_tree.longitude");
      expect(options).toMatchObject({
        replacements: expect.objectContaining({ search: "%Addis%" }),
      });
    });

    it("applies the type filter", async () => {
      queryMock.mockResolvedValueOnce([{ total: 0 }]);

      await getLocationsRepository.getAllLocations(
        buildParams({ type: "neighborhood" }),
      );

      const [sql, options] = queryMock.mock.calls[0];
      expect(sql).toContain("location_tree.type = :type");
      expect(options).toMatchObject({
        replacements: expect.objectContaining({ type: "neighborhood" }),
      });
    });

    it("applies the country code filter", async () => {
      queryMock.mockResolvedValueOnce([{ total: 0 }]);

      await getLocationsRepository.getAllLocations(
        buildParams({ countryCode: "ET" }),
      );

      const [sql, options] = queryMock.mock.calls[0];
      expect(sql).toContain("location_tree.country_code = :countryCode");
      expect(options).toMatchObject({
        replacements: expect.objectContaining({ countryCode: "ET" }),
      });
    });

    it("applies combined filters and pagination together", async () => {
      queryMock.mockResolvedValueOnce([{ total: 0 }]);

      await getLocationsRepository.getAllLocations(
        buildParams({
          limit: 25,
          page: 3,
          search: "Bole",
          type: "neighborhood",
          countryCode: "ET",
          parentLocationId: DISTRICT_ID,
        }),
      );

      const [sql, options] = queryMock.mock.calls[0];
      expect(sql).toContain("location_tree.name ILIKE :search");
      expect(sql).toContain("location_tree.type = :type");
      expect(sql).toContain("location_tree.country_code = :countryCode");
      expect(options).toMatchObject({
        replacements: {
          limit: 25,
          offset: 50,
          search: "%Bole%",
          type: "neighborhood",
          countryCode: "ET",
          parentLocationId: DISTRICT_ID,
        },
      });
    });

    it("paginates around root records and reports the root count", async () => {
      queryMock.mockResolvedValueOnce([{ total: 42 }]).mockResolvedValueOnce([
        buildTreeRow({ id: OTHER_ROOT_ID, name: "Kenya" }),
      ]);

      const result = await getLocationsRepository.getAllLocations(
        buildParams({ page: 2, limit: 20 }),
      );

      expect(queryMock).toHaveBeenCalledTimes(2);
      expect(queryMock.mock.calls[0][0]).toContain(
        "SELECT COUNT(DISTINCT matching_locations.root_id)",
      );
      expect(queryMock.mock.calls[1][0]).toContain("paged_roots");
      expect(queryMock.mock.calls[1][1]).toMatchObject({
        replacements: { limit: 20, offset: 20 },
      });
      expect(result.meta).toEqual({ page: 2, limit: 20, total: 42 });
    });

    it("orders roots by name ascending when requested", async () => {
      queryMock
        .mockResolvedValueOnce([{ total: 1 }])
        .mockResolvedValueOnce([]);

      await getLocationsRepository.getAllLocations(
        buildParams({ order: "asc" }),
      );

      expect(queryMock.mock.calls[1][0]).toContain("ORDER BY root.name ASC");
    });

    it("orders roots by name descending by default", async () => {
      queryMock
        .mockResolvedValueOnce([{ total: 1 }])
        .mockResolvedValueOnce([]);

      await getLocationsRepository.getAllLocations(buildParams());

      expect(queryMock.mock.calls[1][0]).toContain("ORDER BY root.name DESC");
    });

    it("returns an empty result without running the rows query", async () => {
      queryMock.mockResolvedValueOnce([{ total: 0 }]);

      const result = await getLocationsRepository.getAllLocations(
        buildParams(),
      );

      expect(result).toEqual({
        data: [],
        meta: { page: 1, limit: 10, total: 0 },
      });
      expect(queryMock).toHaveBeenCalledTimes(1);
    });

    it("handles a missing count row as zero", async () => {
      queryMock.mockResolvedValueOnce([]);

      const result = await getLocationsRepository.getAllLocations(
        buildParams(),
      );

      expect(result.data).toEqual([]);
      expect(result.meta.total).toBe(0);
    });

    it("passes the supplied transaction to every query", async () => {
      queryMock
        .mockResolvedValueOnce([{ total: 1 }])
        .mockResolvedValueOnce([buildTreeRow()]);

      await getLocationsRepository.getAllLocations(
        buildParams(),
        transaction,
      );

      expect(queryMock).toHaveBeenCalledTimes(2);
      expect(queryMock.mock.calls[0][1]).toMatchObject({ transaction });
      expect(queryMock.mock.calls[1][1]).toMatchObject({ transaction });
    });

    it("does not pass a transaction when none is supplied", async () => {
      queryMock
        .mockResolvedValueOnce([{ total: 1 }])
        .mockResolvedValueOnce([buildTreeRow()]);

      await getLocationsRepository.getAllLocations(buildParams());

      expect(queryMock.mock.calls[0][1]).toMatchObject({
        transaction: undefined,
      });
      expect(queryMock.mock.calls[1][1]).toMatchObject({
        transaction: undefined,
      });
    });

    it("converts decimal coordinates into numbers", async () => {
      queryMock.mockResolvedValueOnce([{ total: 1 }]).mockResolvedValueOnce([
        buildTreeRow({
          latitude: "9.032000",
          longitude: "38.746900",
        }),
      ]);

      const result = await getLocationsRepository.getAllLocations(
        buildParams(),
      );

      expect(result.data[0].latitude).toBe(9.032);
      expect(result.data[0].longitude).toBe(38.7469);
    });

    it("propagates count query database errors", async () => {
      const databaseError = new Error("count failed");
      queryMock.mockRejectedValueOnce(databaseError);

      const promise = getLocationsRepository.getAllLocations(
        buildParams(),
      );

      await expect(promise).rejects.toBe(databaseError);
    });

    it("propagates rows query database errors", async () => {
      const databaseError = new Error("select failed");
      queryMock
        .mockResolvedValueOnce([{ total: 1 }])
        .mockRejectedValueOnce(databaseError);

      const promise = getLocationsRepository.getAllLocations(
        buildParams(),
      );

      await expect(promise).rejects.toBe(databaseError);
    });
  });

  describe("getOneLocation", () => {
    it("returns an existing location with parent information", async () => {
      queryMock.mockResolvedValueOnce([
        {
          id: DISTRICT_ID,
          name: "Addis Ababa",
          type: "district",
          country_code: "ET",
          latitude: "9.032000",
          longitude: "38.746900",
          parent_id: COUNTRY_ID,
          parent_name: "Ethiopia",
        },
      ]);

      const result = await getLocationsRepository.getOneLocation(DISTRICT_ID);

      expect(result).toEqual({
        id: DISTRICT_ID,
        name: "Addis Ababa",
        type: "district",
        country_code: "ET",
        latitude: 9.032,
        longitude: 38.7469,
        parent_location: { id: COUNTRY_ID, name: "Ethiopia" },
      });
    });

    it("returns a null parent for a root location", async () => {
      queryMock.mockResolvedValueOnce([
        {
          id: COUNTRY_ID,
          name: "Ethiopia",
          type: "country",
          country_code: "ET",
          latitude: null,
          longitude: null,
          parent_id: null,
          parent_name: null,
        },
      ]);

      const result = await getLocationsRepository.getOneLocation(COUNTRY_ID);

      expect(result?.parent_location).toBeNull();
      expect(result?.latitude).toBeNull();
      expect(result?.longitude).toBeNull();
    });

    it("retrieves only the requested location and its parent", async () => {
      queryMock.mockResolvedValueOnce([]);

      await getLocationsRepository.getOneLocation(DISTRICT_ID);

      const [sql, options] = queryMock.mock.calls[0];
      expect(sql).toContain("WHERE location.id = :locationId");
      expect(sql).toContain("LIMIT 1");
      expect(sql).toContain(
        "LEFT JOIN locations parent ON location.parent_location_id = parent.id",
      );
      expect(sql).not.toContain("WITH RECURSIVE");
      expect(options).toMatchObject({
        replacements: { locationId: DISTRICT_ID },
      });
    });

    it("passes the supplied transaction", async () => {
      queryMock.mockResolvedValueOnce([]);

      await getLocationsRepository.getOneLocation(
        DISTRICT_ID,
        transaction,
      );

      expect(queryMock.mock.calls[0][1]).toMatchObject({ transaction });
    });

    it("does not pass a transaction when none is supplied", async () => {
      queryMock.mockResolvedValueOnce([]);

      await getLocationsRepository.getOneLocation(DISTRICT_ID);

      expect(queryMock.mock.calls[0][1]).toMatchObject({
        transaction: undefined,
      });
    });

    it("returns null when the location does not exist", async () => {
      queryMock.mockResolvedValueOnce([]);

      const result = await getLocationsRepository.getOneLocation(DISTRICT_ID);

      expect(result).toBeNull();
    });

    it("propagates database errors", async () => {
      const databaseError = new Error("select failed");
      queryMock.mockRejectedValueOnce(databaseError);

      const promise = getLocationsRepository.getOneLocation(DISTRICT_ID);

      await expect(promise).rejects.toBe(databaseError);
    });
  });

  describe("getLocationsByIds", () => {
    it("retrieves multiple locations in one batched query", async () => {
      const locations = [
        { id: COUNTRY_ID, name: "Ethiopia" },
        { id: DISTRICT_ID, name: "Addis Ababa" },
      ];
      const findAllMock = jest
        .spyOn(Locations, "findAll")
        .mockResolvedValue(locations as never);

      const result = await getLocationsRepository.getLocationsByIds([
        COUNTRY_ID,
        DISTRICT_ID,
      ]);

      expect(result).toBe(locations);
      expect(findAllMock).toHaveBeenCalledTimes(1);
      expect(findAllMock).toHaveBeenCalledWith({
        attributes: ["id", "name"],
        where: { id: { [Op.in]: [COUNTRY_ID, DISTRICT_ID] } },
        transaction: undefined,
      });
    });

    it("returns an empty array without querying when no ids are supplied", async () => {
      const findAllMock = jest.spyOn(Locations, "findAll");

      const result = await getLocationsRepository.getLocationsByIds([]);

      expect(result).toEqual([]);
      expect(findAllMock).not.toHaveBeenCalled();
    });

    it("passes the supplied transaction to the query", async () => {
      const findAllMock = jest
        .spyOn(Locations, "findAll")
        .mockResolvedValue([] as never);

      await getLocationsRepository.getLocationsByIds(
        [COUNTRY_ID],
        transaction,
      );

      expect(findAllMock).toHaveBeenCalledWith(
        expect.objectContaining({ transaction }),
      );
    });

    it("propagates database errors", async () => {
      const databaseError = new Error("select failed");
      jest.spyOn(Locations, "findAll").mockRejectedValue(databaseError as never);

      const promise = getLocationsRepository.getLocationsByIds([COUNTRY_ID]);

      await expect(promise).rejects.toBe(databaseError);
    });
  });
});
