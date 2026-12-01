import { Op, QueryTypes, type Transaction } from "sequelize";
import type { Sequelize } from "sequelize-typescript";
import { Locations } from "../../../Infrastructure/postgres-sequelize/models/Locations";
import type { PaginationResponse } from "../../../shared/types/pagination";
import type {
  GetHierarchicalLocationSchema,
  GetLocationSchema,
} from "../response-schemas/getLocations.schema";
import type { GetAllLocationsParams } from "../types/getLocations.type";

interface LocationTreeRow {
  id: string;
  name: string;
  type: string;
  parent_location_id: string | null;
  country_code: string;
  latitude: string | number | null;
  longitude: string | number | null;
  root_id: string;
}

interface LocationRow {
  id: string;
  name: string;
  type: string;
  country_code: string;
  latitude: string | number | null;
  longitude: string | number | null;
  parent_id: string | null;
  parent_name: string | null;
}

interface CountRow {
  total: number | string;
}

export class GetLocationsRepository {
  constructor(private readonly sequelize: Sequelize) {}

  async getAllLocations(
    params: GetAllLocationsParams,
    transaction?: Transaction,
  ): Promise<PaginationResponse<GetHierarchicalLocationSchema>> {
    const {
      limit,
      page,
      order,
      search,
      type,
      parentLocationId,
      countryCode,
    } = params;

    const replacements: Record<string, unknown> = {
      limit,
      offset: (page - 1) * limit,
    };

    const rootCondition = parentLocationId
      ? "l.id = :parentLocationId"
      : "l.parent_location_id IS NULL";

    if (parentLocationId) {
      replacements.parentLocationId = parentLocationId;
    }

    const filterConditions = this.buildFilterConditions(
      { search, type, countryCode },
      replacements,
    );

    const treeCte = this.buildTreeCte(rootCondition, filterConditions);

    const countQuery = `
      ${treeCte}
      SELECT COUNT(DISTINCT matching_locations.root_id)::int AS total
      FROM matching_locations
    `;

    const rowsQuery = `
      ${treeCte},
      included_locations AS (
        SELECT DISTINCT unnest(matching_locations.path) AS id
        FROM matching_locations
      ),
      paged_roots AS (
        SELECT matching_locations.root_id
        FROM matching_locations
        INNER JOIN locations root ON root.id = matching_locations.root_id
        GROUP BY matching_locations.root_id, root.name
        ORDER BY root.name ${order === "asc" ? "ASC" : "DESC"},
                 matching_locations.root_id ASC
        LIMIT :limit OFFSET :offset
      )
      SELECT
        tree.id,
        tree.name,
        tree.type,
        tree.parent_location_id,
        tree.country_code,
        tree.latitude,
        tree.longitude,
        tree.root_id
      FROM location_tree tree
      INNER JOIN paged_roots ON paged_roots.root_id = tree.root_id
      WHERE tree.id IN (SELECT id FROM included_locations)
    `;

    const countRows = await this.sequelize.query<CountRow>(countQuery, {
      replacements,
      type: QueryTypes.SELECT,
      transaction,
    });

    const total = Number(countRows[0]?.total ?? 0);

    if (total === 0) {
      return {
        data: [],
        meta: { page, limit, total },
      };
    }

    const rows = await this.sequelize.query<LocationTreeRow>(rowsQuery, {
      replacements,
      type: QueryTypes.SELECT,
      transaction,
    });

    return {
      data: this.buildHierarchy(rows),
      meta: { page, limit, total },
    };
  }

  async getLocationsByIds(
    locationIds: string[],
    transaction?: Transaction,
  ): Promise<Locations[]> {
    if (locationIds.length === 0) {
      return [];
    }

    return Locations.findAll({
      attributes: ["id", "name"],
      where: { id: { [Op.in]: locationIds } },
      transaction,
    });
  }

  async getOneLocation(
    locationId: string,
    transaction?: Transaction,
  ): Promise<GetLocationSchema | null> {
    const rows = await this.sequelize.query<LocationRow>(
      `
        SELECT
          location.id,
          location.name,
          location.type,
          location.country_code,
          location.latitude,
          location.longitude,
          parent.id AS parent_id,
          parent.name AS parent_name
        FROM locations location
        LEFT JOIN locations parent ON location.parent_location_id = parent.id
        WHERE location.id = :locationId
        LIMIT 1
      `,
      {
        replacements: { locationId },
        type: QueryTypes.SELECT,
        transaction,
      },
    );

    const row = rows[0];

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      name: row.name,
      type: row.type as GetLocationSchema["type"],
      country_code: row.country_code,
      latitude: this.toNumber(row.latitude),
      longitude: this.toNumber(row.longitude),
      parent_location:
        row.parent_id && row.parent_name
          ? { id: row.parent_id, name: row.parent_name }
          : null,
    };
  }

  private buildTreeCte(
    rootCondition: string,
    filterConditions: string[],
  ): string {
    return `
      WITH RECURSIVE location_tree AS (
        SELECT
          l.id,
          l.name,
          l.type,
          l.parent_location_id,
          l.country_code,
          l.latitude,
          l.longitude,
          l.id AS root_id,
          ARRAY[l.id]::uuid[] AS path,
          0 AS depth
        FROM locations l
        WHERE ${rootCondition}

        UNION ALL

        SELECT
          child.id,
          child.name,
          child.type,
          child.parent_location_id,
          child.country_code,
          child.latitude,
          child.longitude,
          parent.root_id,
          parent.path || child.id,
          parent.depth + 1
        FROM locations child
        INNER JOIN location_tree parent
          ON child.parent_location_id = parent.id
        WHERE NOT child.id = ANY(parent.path)
      ),
      matching_locations AS (
        SELECT
          location_tree.id,
          location_tree.root_id,
          location_tree.path
        FROM location_tree
        WHERE ${filterConditions.join(" AND ")}
      )
    `;
  }

  private buildFilterConditions(
    filters: {
      search?: string;
      type?: string;
      countryCode?: string;
    },
    replacements: Record<string, unknown>,
  ): string[] {
    const conditions: string[] = ["TRUE"];

    if (filters.search) {
      conditions.push("location_tree.name ILIKE :search");
      replacements.search = `%${filters.search}%`;
    }

    if (filters.type) {
      conditions.push("location_tree.type = :type");
      replacements.type = filters.type;
    }

    if (filters.countryCode) {
      conditions.push("location_tree.country_code = :countryCode");
      replacements.countryCode = filters.countryCode;
    }

    return conditions;
  }

  private buildHierarchy(
    rows: LocationTreeRow[],
  ): GetHierarchicalLocationSchema[] {
    const nodes = new Map<string, GetHierarchicalLocationSchema>();
    const rootIds: string[] = [];

    for (const row of rows) {
      const node: GetHierarchicalLocationSchema = {
        id: row.id,
        name: row.name,
        type: row.type as GetHierarchicalLocationSchema["type"],
        country_code: row.country_code,
        latitude: this.toNumber(row.latitude),
        longitude: this.toNumber(row.longitude),
        child_locations: [],
      };

      nodes.set(row.id, node);

      if (row.id === row.root_id) {
        rootIds.push(row.id);
      }
    }

    for (const row of rows) {
      const node = nodes.get(row.id);
      const parent =
        row.parent_location_id !== null
          ? nodes.get(row.parent_location_id)
          : undefined;

      if (node && parent) {
        parent.child_locations.push(node);
      }
    }

    const sortChildren = (items: GetHierarchicalLocationSchema[]): void => {
      items.sort((left, right) => left.name.localeCompare(right.name));

      for (const item of items) {
        sortChildren(item.child_locations);
      }
    };

    const roots = rootIds
      .map((id) => nodes.get(id))
      .filter((node): node is GetHierarchicalLocationSchema => Boolean(node));

    sortChildren(roots);

    return roots;
  }

  private toNumber(value: string | number | null): number | null {
    if (value === null || value === undefined) {
      return null;
    }

    return Number(value);
  }
}
