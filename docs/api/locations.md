# Locations API

Covers location hierarchy routes in `src/domains/locations/`, mounted at **`/api/v1/locations`** in `src/App.ts`. OpenAPI tag: **`Locations`**.

- Related docs: [README (index, conventions, RBAC)](./README.md) · [Location Requests](./location-requests.md) (user-submitted new location requests; reuses location errors and lookups) · [Users](./users.md) (`users.location_id` references locations)

## Contents

- [Domain rules & schema facts](#domain-rules--schema-facts)
- [Shared location shapes](#shared-location-shapes)
- [`GET /api/v1/locations`](#get-apiv1locations)
- [`GET /api/v1/locations/{location_id}`](#get-apiv1locationslocation_id)
- [`POST /api/v1/locations`](#post-apiv1locations)
- [`PUT /api/v1/locations/{location_id}`](#put-apiv1locationslocation_id)
- [`DELETE /api/v1/locations/{location_id}`](#delete-apiv1locationslocation_id)
- [Domain error reference](#domain-error-reference)
- [OpenAPI vs implementation discrepancies](#openapi-vs-implementation-discrepancies)

---

## Domain rules & schema facts

- **Public reads, protected writes:**
  - `GET /api/v1/locations` and `GET /api/v1/locations/{location_id}` are **public**: no `authenticate` middleware and no permission checks (sending a bad or expired cookie does not affect them).
  - `POST`, `PUT`, `DELETE` run `authenticate` **before** `validate`. Missing cookie → `401` `{ "success": false, "message": "Unauthorized", "detail": "Authentication is required." }`; expired Redis session → `500` generic `"The requested operation could not be completed"`.
- **Permissions (from seed `rbac.js`):**

| Operation | Permission | `customer` | `moderator` | `admin` | `superadmin` |
|---|---|:-:|:-:|:-:|---|
| Create location | `location.create` | — | — | ✓ | ✓ |
| Update location | `location.update` | — | — | ✓ | ✓ |
| Delete location | `location.delete` | — | — | — | ✓ |

- **Hard delete, not soft delete:** `locations` has **no** `deleted_at` column. `DELETE` physically removes the row with `Locations.destroy`. It is referenced by other tables — see FK effects below.
- **DB columns & constraints (`locations` table):**
  - `id` UUID PK, `name` `VARCHAR(255)` NOT NULL, `type` `VARCHAR(30)` NOT NULL, `country_code` `CHAR(2)` NOT NULL, `latitude`/`longitude` `DECIMAL(9,6)` nullable, `parent_location_id` UUID nullable, `created_at`/`updated_at` timestamps.
  - **Type CHECK constraint:** `type IN ('country', 'city', 'district', 'neighborhood')`. **`"city"` is valid in the database** and used by the location **seed data** (Ethiopia → Addis Ababa → Bole, Kenya → Nairobi → Westlands). However, `POST`/`PUT` Zod schemas and OpenAPI `type` enums only accept `["country", "district", "neighborhood"]` — `"city"` **cannot** be created or set through the API.
  - **Uniqueness:** PostgreSQL `UNIQUE NULLS NOT DISTINCT` on `(name, type, parent_location_id)` (constraint name `locations_name_type_parent_location_id_key`). Consequences:
    - Only **one root** per `(name, type)` when `parent_location_id IS NULL` (Postgres treats NULLs as equal here).
    - Comparison is **case-sensitive** — `"Bole"` and `"bole"` with the same parent can coexist.
    - Duplicate insert/update raises a DB `UniqueConstraintError` which is **not** mapped to `409`: `POST` wraps it in `500 LocationCreationError` and `PUT` wraps it in `500 LocationUpdateError`.
  - **Coordinates:** `DECIMAL(9, 6)` — at most 9 digits total and 6 decimal places. Zod checks only `z.number()` (no `-90..90` / `-180..180` range checks anywhere). Values with >3 integer digits (e.g. `latitude: 1234`) pass Zod and fail at Postgres with numeric field overflow → **`500`** (`LocationCreationError`/`LocationUpdateError`), not `400`. Values like `9.1234567` are **rounded by Postgres** to 6 decimal places.
  - **`country_code`:** `z.string().length(2)` — no trim, no uppercase normalization, no letter-only check. `CHAR(2)` pads shorter values (length is already 2 so no padding) and is case-sensitive in DB equality filters (`GET` `country_code` filter is case-sensitive, while parent `country_code` checks in services use `.toUpperCase()`).
- **Allowed parent hierarchy (`ALLOWED_PARENT_TYPES`):**

| Child `type` | Allowed `parent.type` values | Can be a root (`parent_location_id: null`)? |
|---|---|---|
| `country` | *(none — must not have a parent)* | **Yes** |
| `district` | `country`, **`city`** (legacy) | No — requires a parent |
| `neighborhood` | `district` | No — requires a parent |
| *(DB-only legacy)* `city` | `country` | No — legacy rows exist in DB/seed |

  Notice that because `city` is allowed as a parent for `district` (`district: ["country", "city"]`), a `district` can be attached under a seeded legacy `city` (like Addis Ababa) — even though `POST` cannot create a new `city`. Conversely, `neighborhood` **cannot** be created directly under a `city` (`ALLOWED_PARENT_TYPES.neighborhood` is only `["district"]`), so under legacy seed hierarchies a `neighborhood` requires first creating a `district` under the `city`.

- **Foreign keys referencing `locations.id` (effect of `DELETE`):**

| Referencing column | FK delete behavior | Effect when deleting a location |
|---|---|---|
| `locations.parent_location_id` (child locations) | `ON DELETE RESTRICT` | **Blocks delete** → `500 LocationDeletionError` (even if child rows would only be re-parented, delete is rejected) |
| `location_requests.parent_location_id` | `ON DELETE RESTRICT` | **Blocks delete** → `500 LocationDeletionError` if any location request (any status) references it as parent |
| `users.location_id` | No `onDelete` specified → Postgres **`NO ACTION`** | **Blocks delete** → `500 LocationDeletionError` if any user (including soft-deleted users!) has this `location_id` — note new users register with `DEFAULT_LOCATION_ID`, and `PATCH /users/me` can set it |
| `listing_locations.location_id` | `ON DELETE RESTRICT` (restored by migration `20261202010000`) | **Blocks delete** → `500 LocationDeletionError` if any listing is linked to this location |
| `shop_locations.location_id` | **`ON DELETE CASCADE`** | **Silently deletes** matching `shop_locations` rows linking shops to this location! |

---

## Shared location shapes

There are **three different `data` object layouts** across the 5 endpoints:

| Endpoint | Field layout (`data`) | `latitude`/`longitude` types | `type` at runtime |
|---|---|---|---|
| `GET /api/v1/locations` (`data.data` items) | `id`, `name`, `type`, `country_code`, `latitude`, `longitude`, `child_locations` (recursive array of same node shape) | **`number` \| `null`** | Can be `"city"` for legacy rows |
| `GET /api/v1/locations/{location_id}` | `id`, `name`, `type`, `country_code`, `latitude`, `longitude`, `parent_location` (`{ "id", "name" }` \| `null`) — **no `parent_location_id`, no timestamps, no `child_locations`** | **`number` \| `null`** | Can be `"city"` |
| `POST /api/v1/locations` | `id`, `name`, `type`, `parent_location_id` (`string` \| `null`), `country_code`, `latitude`, `longitude`, `created_at`, `updated_at` — **no nested `parent_location` or `child_locations`** | **`string` \| `null`** (raw `DECIMAL` strings from Sequelize model attribute, e.g. `"9.030000"`) | Only `country`/`district`/`neighborhood` |
| `PUT /api/v1/locations/{location_id}` | Same field layout as `POST` (`id`, `name`, `type`, `parent_location_id`, `country_code`, `latitude`, `longitude`, `created_at`, `updated_at`) | **`number` \| `null`** (converted via `Number(...)` — **different from `POST`**!) | Can be `"city"` if existing row had legacy type and `type` wasn't changed |

- `POST` `created_at`/`updated_at` are explicit `.toISOString()` strings; `PUT` `created_at`/`updated_at` are `Date` objects serialized by `JSON.stringify` → also ISO 8601 strings.
- In `PUT`, `type` may return `"city"` only if the row already had `type = 'city'` in DB and `type` was omitted in the request (for example updating only `name` or `latitude` of seeded Addis Ababa). `PUT` TypeScript interface `UpdateLocationResponse.type` declares `"country" | "district" | "neighborhood"`, but at runtime `location.type` is returned unchanged from the DB model.

---

### `GET /api/v1/locations`

Public hierarchical tree query with pagination over **root nodes**.

- **Authentication:** none (public, `createGetLocationsRoutes` does not attach `authenticate`).
- **Middleware order:** `validate({ query: getAllLocationsSchema })` → controller.
- **Permissions:** none.

**Query parameters** (`src/domains/locations/request-schemas/getLocations.schema.ts`):

| Parameter | Type | Required | Default | Constraints / behavior |
|---|---|---|---|---|
| `limit` | integer (string coerced) | **Yes** | — | `1` to `100`. Applied to **root trees**, not total nodes. |
| `page` | integer (string coerced) | **Yes** | — | `>= 1`. Offset `(page - 1) * limit` applied to roots. |
| `order` | `"asc"` \| `"desc"` | No | `"desc"` | Sort direction used **only in SQL to choose which root rows land on the requested page** (`ORDER BY root.name ASC/DESC, root_id ASC`). Returned `data` and nested arrays are re-sorted ascending (see below). |
| `search` | string | No | — | `.trim().min(1)` — matched with `name ILIKE '%<search>%'` on nodes (SQL `%`/`_` in search act as wildcards; no escaping is applied by repository replacements). |
| `type` | `"country"` \| `"district"` \| `"neighborhood"` | No | — | Exact match on node `type` within filter. Cannot filter `type=city` via query param (`city` fails Zod enum → `400`). |
| `parent_location_id` | string (UUID) | No | — | **Tree anchor**: replaces root condition `l.parent_location_id IS NULL` with `l.id = :parentLocationId`. The named node becomes a **root** of the returned forest (its own `child_locations` populated); it is **not** omitted and its parent is not shown. |
| `country_code` | string | No | — | `length(2)` exact match on `country_code`. |

**SQL & tree construction semantics (`GetLocationsRepository.getAllLocations`):**

1. **Recursive CTE `location_tree`:** starts from root nodes (`l.parent_location_id IS NULL`, or the single node `l.id = parent_location_id` when `parent_location_id` is given) and walks children with `UNION ALL ... INNER JOIN location_tree parent ON child.parent_location_id = parent.id WHERE NOT child.id = ANY(parent.path)` — **cycle-guarded via a UUID `path` array, with no maximum depth limit**.
2. **`matching_locations`:** filters `location_tree` rows by `name ILIKE`, `type =`, `country_code =` (whichever filters were supplied; with no filters all rows in the tree match).
3. **`included_locations`:** takes `DISTINCT unnest(matching_locations.path)` — i.e. **each matching node plus all of its ancestors along the path back to the tree root** are included. **Non-matching descendants of a matching node are NOT included** (unlike a filter that expands whole subtrees). A matching parent therefore appears with only the children that (or whose descendants) matched.
4. **Pagination & `total`:**
   - `total` = `COUNT(DISTINCT matching_locations.root_id)` — **the number of distinct root trees containing at least one matching node**, NOT the number of matching nodes and NOT the number of total locations.
   - `paged_roots` selects `limit` root IDs ordered by `root.name` according to `order` (tie-broken by `root_id ASC`).
    - Final query returns all `tree` rows belonging to `paged_roots` and present in `included_locations`. Every matching node's `path` array (its root-to-node ancestor IDs) is added to `included_locations`, so the root of every `paged_roots` tree is always in `included_locations` and included in the result — even when only a descendant matched the filters and the root itself did not. `total` is never 0 when `data` is non-empty.
   - If `total === 0`, service returns early with `data: []` and `meta: { page, limit, total: 0 }`.
5. **`buildHierarchy` re-sort:** builds node map and nests children under parents present in `nodes`, then recursively sorts `roots` and **every** `child_locations` array **ascending by `name` using JS `localeCompare`**. Thus:
   - **`order: "desc"` does NOT make `data` or `child_locations` descending.** It only reverses the page-selection order of roots (page 1 of `desc` contains the alphabetically last roots, but those roots are then printed in ascending name order!). Also note `localeCompare` (locale-aware collation, e.g. `"a"` vs `"B"`) differs from Postgres `ORDER BY name` collation, so page membership order and displayed order can even disagree on ordering direction for edge-case names.

**Success (`200`):** `message: "Locations retrieved successfully."`, `data = { data: [...], meta: { page, limit, total } }`.

```json
{
  "success": true,
  "message": "Locations retrieved successfully.",
  "data": {
    "data": [
      {
        "id": "10000000-0000-4000-8000-000000000002",
        "name": "Ethiopia",
        "type": "country",
        "country_code": "ET",
        "latitude": 9.03,
        "longitude": 38.74,
        "child_locations": [
          {
            "id": "20000000-0000-4000-8000-000000000001",
            "name": "Addis Ababa",
            "type": "city",
            "country_code": "ET",
            "latitude": null,
            "longitude": null,
            "child_locations": [
              {
                "id": "30000000-0000-4000-8000-000000000001",
                "name": "Bole",
                "type": "district",
                "country_code": "ET",
                "latitude": null,
                "longitude": null,
                "child_locations": []
              }
            ]
          }
        ]
      }
    ],
    "meta": { "page": 1, "limit": 20, "total": 1 }
  }
}
```

(Illustrative UUIDs; `type: "city"` demonstrates actual runtime behavior on legacy seed rows. Coordinates in example are illustrative numbers — real `Number("9.030000")` is `9.03`.)

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Missing `limit`/`page`, `limit > 100`, non-UUID `parent_location_id`, `type: "city"` or other invalid enum, `country_code` length ≠ 2, `search: ""`, `order` invalid |
| 500 | `"Unable to retrieve locations."` | DB query failure in `GetLocationsRepository` (wrapped by `GetLocationsService` in `LocationReadError`) |

---

### `GET /api/v1/locations/{location_id}`

Fetches one location with its immediate parent summary (`{ id, name }`). **Returns `200` with `data: null` when not found — never `404`.**

- **Authentication:** none (public).
- **Middleware order:** `validate({ params: getOneLocationSchema })` → controller.

**Path parameters:**

| Name | Type | Required | Constraints |
|---|---|---|---|
| `location_id` | string (UUID) | Yes | `z.uuid()`. Non-UUID → `400 Validation error`. Note param key is `location_id` (mapped to `location_id` / `id` in controller). |

**Behavior:** `GetLocationsService.getOneLocation` runs a raw SQL `SELECT` with `LEFT JOIN locations parent ON location.parent_location_id = parent.id` (single query, no recursion):
- Found → returns flat row with `latitude`/`longitude` converted to `number | null` and `parent_location: { id, name }` (or `null` for root). Note condition `row.parent_id && row.parent_name` — if parent `name` were ever empty string, `parent_location` would be `null`, but `name` is non-empty in practice.
- Not found → returns `null` from repository and service → controller still sends **`200`** with `data: null`.

**Success (`200`, found):** `message: "Location retrieved successfully."`

```json
{
  "success": true,
  "message": "Location retrieved successfully.",
  "data": {
    "id": "30000000-0000-4000-8000-000000000001",
    "name": "Bole",
    "type": "district",
    "country_code": "ET",
    "latitude": null,
    "longitude": null,
    "parent_location": {
      "id": "20000000-0000-4000-8000-000000000001",
      "name": "Addis Ababa"
    }
  }
}
```

**Success (`200`, unknown UUID):**

```json
{
  "success": true,
  "message": "Location retrieved successfully.",
  "data": null
}
```

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | `location_id` is not a valid UUID |
| 500 | `"Unable to retrieve locations."` | DB query failure (`LocationReadError`) |

---

### `POST /api/v1/locations`

Creates a location (`admin` or `superadmin` via `location.create`).

- **Authentication:** required (`authenticate` before router validation).
- **Middleware order:** `authenticate` → `validate({ body: createLocationSchema })` → controller.

**Request body** (`src/domains/locations/request-schemas/createLocations.schema.ts`):

| Field | Type | Required | Constraints |
|---|---|---|---|
| `name` | string | **Yes** | `.trim().min(1).max(255)`. |
| `type` | `"country"` \| `"district"` \| `"neighborhood"` | **Yes** | `"city"` rejected with `400`. |
| `parent_location_id` | string (UUID) | Conditional | `z.uuid().optional()`. **Not nullable** — explicit `null` fails Zod with `400` (omit the key instead for root countries). Required by hierarchy rules for non-countries. |
| `country_code` | string | **Yes** | `z.string().length(2)` — no trim or case normalization (`"et"` stored as lowercase `"et"`). |
| `latitude` | number | No | `z.number()` (non-null — `null` fails Zod on create!). Omit to store SQL `NULL`. |
| `longitude` | number | No | `z.number()` (non-null — `null` fails Zod on create!). Omit to store SQL `NULL`. |

**Exact check sequence (`CreateLocationsService.createLocation`):**

1. `userId` non-empty (`401 UnauthorizedError`), then permission **`location.create`** → `403 ForbiddenError` if false. Both happen **before** opening a transaction.
2. **`validateRootHierarchy(payload)` — outside transaction, before any parent DB lookup:**
   - `type === "country"` and `parent_location_id` truthy → **`400`** `InvalidLocationHierarchyError` with message **`"A country location cannot have a parent location."`**.
   - `type !== "country"` and no `parent_location_id` → **`400`** `InvalidLocationHierarchyError` with message `` **`A ${type} location requires a parent location.`** `` (e.g. `"A district location requires a parent location."`, `"A neighborhood location requires a parent location."`).
3. Inside Postgres transaction, if `parent_location_id` is provided:
   - `getLocationsService.getOneLocation(parent_location_id, tx)` → `null` → **`404` `LocationNotFoundError`** with message **`"The requested parent location was not found."`**. (DB error during this lookup is `ApplicationError` `LocationReadError` `500` and rethrown unchanged.)
   - **`validateParentHierarchy`:** checks `parent.type` against `ALLOWED_PARENT_TYPES[payload.type]`. Not allowed → **`400` `InvalidLocationHierarchyError`** with message `` **`A ${payload.type} location cannot be a child of a ${parentType} location.`** `` (e.g. `"A neighborhood location cannot be a child of a city location."` or `"A district location cannot be a child of a district location."`).
   - **Country code match:** `parent.country_code.toUpperCase() !== payload.country_code.toUpperCase()` → **`400` `LocationCountryCodeMismatchError`** (`"The parent location country code does not match."`). Case-insensitive check (`"et"` matches `"ET"`), but the exact casing supplied in `payload.country_code` is what gets stored.
4. Inserts row via `Locations.create` (`parentLocationId: payload.parent_location_id ?? null`, coordinates `String(value)` or `null`).
   - Duplicate `(name, type, parent_location_id)` or numeric overflow → non-`ApplicationError` wrapped in **`500` `LocationCreationError`** (`"Unable to create the location."`). Unique conflicts are **never `409`**.
5. Commits and returns `CreateLocationResponse` (`latitude`/`longitude` raw Sequelize model strings or `null`, `created_at`/`updated_at` `.toISOString()`).

**Success (`201`):** `message: "Location created successfully."`

```json
{
  "success": true,
  "message": "Location created successfully.",
  "data": {
    "id": "8f3c1a2b-9d4e-4f1a-8b2c-123456789abc",
    "name": "Kazanchis",
    "type": "neighborhood",
    "parent_location_id": "30000000-0000-4000-8000-000000000001",
    "country_code": "ET",
    "latitude": "9.018500",
    "longitude": "38.752000",
    "created_at": "2026-12-24T10:00:00.000Z",
    "updated_at": "2026-12-24T10:00:00.000Z"
  }
}
```

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Missing required field, `type: "city"`, `parent_location_id: null` or non-UUID, `country_code` ≠ 2 chars, `latitude`/`longitude` `null` or non-number |
| 400 | `"A country location cannot have a parent location."` | `type: "country"` with `parent_location_id` (thrown before tx) |
| 400 | `"A district location requires a parent location."` / `"A neighborhood location requires a parent location."` | Non-country type without `parent_location_id` (thrown before tx) |
| 400 | `"A <type> location cannot be a child of a <parentType> location."` | Invalid parent/child type combination |
| 400 | `"The parent location country code does not match."` | Case-insensitive mismatch with parent's `country_code` |
| 401 | `"Unauthorized"` | Missing session cookie |
| 403 | `"You do not have permission to perform this action."` | Lacking `location.create` (customers and moderators lack it) |
| 404 | `"The requested parent location was not found."` | `parent_location_id` does not match any row in `locations` |
| 500 | `"Unable to create the location."` | Duplicate `(name, type, parent_location_id)`, coordinate numeric overflow, DB connection/insert failure |
| 500 | `"The requested operation could not be completed"` | Expired Redis session cookie |

---

### `PUT /api/v1/locations/{location_id}`

Updates supplied fields of an existing location (full replacement semantics are **not** used — omitted fields are left unchanged; only nullable fields accept `null` to clear).

- **Authentication:** required (`authenticate`).
- **Middleware order:** `authenticate` → `validate({ params: getOneLocationSchema, body: updateLocationSchema })` → controller. Param is `location_id`; body schema key names are `name`, `type`, `parent_location_id`, `country_code`, `latitude`, `longitude`.

**Path parameters:** `location_id` (string UUID, required, `z.uuid()`).

**Request body** (`updateLocationSchema` — every field optional, at least one required):

| Field | Type | Nullable in body? | Notes |
|---|---|---|---|
| `name` | string | No | `.trim().min(1).max(255)`. |
| `type` | `"country"` \| `"district"` \| `"neighborhood"` | No | `"city"` rejected. |
| `parent_location_id` | string (UUID) | **Yes** (`null` allowed) | `null` clears parent (only valid if effective type is `country`). |
| `country_code` | string | No | `length(2)`. |
| `latitude` | number | **Yes** (`null` allowed) | `null` clears coordinate to SQL `NULL`. |
| `longitude` | number | **Yes** (`null` allowed) | `null` clears coordinate to SQL `NULL`. |

\* At-least-one-field rule: checks `!== undefined` on any of the 6 fields — so `{ "parent_location_id": null }` **does pass Zod** (it clears the parent). Empty `{}` (or a body containing only unknown keys after stripping) fails with `400` `message: "Validation error"`, `detail: [{ "path": "name", "message": "At least one field must be provided." }]`.

**Exact check sequence (`UpdateLocationsService.updateLocation`):**

1. `userId` check (`401`), then permission **`location.update`** → `403` if false. Runs **before** self-parent validation and before any existence lookup — callers without `location.update` always get `403` even for nonexistent `location_id` or invalid hierarchy.
2. **Self-parent check (before transaction):** `if (payload.parent_location_id === locationId)` → **`400` `InvalidLocationHierarchyError`** `"A location cannot be its own parent."` (thrown even if `locationId` doesn't exist in DB).
3. Opens transaction and runs `validateHierarchyChange(locationId, payload, tx)`. Branch logic:

| Branch condition | Lookups & checks performed | Failure outcomes |
|---|---|---|
| `parent_location_id` provided as `null` | If `type` omitted, loads existing location (`loadExistingLocation`). If `type` supplied, **skips loading existing location** and uses `payload.type`. Calls `validateHierarchy(effectiveType, false)`. | `404` `"The requested location was not found."` if existing lookup needed and row missing; `400` `` `A ${effectiveType} location requires a parent location.` `` when `effectiveType !== "country"` (the country-with-parent `400` branch is unreachable here because `hasParent=false`). **Does not check descendants or country_code when clearing parent!** |
| `parent_location_id` provided as non-null UUID | (a) Fetches `parent` via `getOneLocation(parentId, tx)`. (b) `ensureNotDescendant(locationId, parent, tx)` walks up parent chain from parent's parent (cycle-guarded with `visited` set; stops if an ancestor row is missing). (c) Loads `existing` if `type` omitted OR `country_code` omitted. (d) `validateHierarchy(effectiveType, true, parent.type)`. (e) Compares `effectiveCountryCode` (`payload.country_code ?? existing.country_code`) vs `parent.country_code` case-insensitively. | `404` `"The requested parent location was not found."` if new parent missing; `400` `"A location cannot be moved under one of its descendants."` if new parent is a descendant of `locationId` (self was already caught in step 2); `404` `"The requested location was not found."` if `locationId` itself doesn't exist (`existing` missing — **except** note: when `type` and `country_code` are **both** supplied, `existing` is **skipped** here and nonexistent `locationId` fails later at repo update with the same `404`); `400` `"A <type> location cannot be a child of a <parentType> location."`; `400` `"The parent location country code does not match."`. |
| `parent_location_id` omitted, `type` omitted (only `name`, `country_code`, `latitude`, `longitude` changing) | Returns **immediately** — **zero lookups** inside `validateHierarchyChange` (no `404` until repo update, and **no parent country-code check when changing `country_code` alone**!). | `404` at repo update if `location_id` missing. **A root's or child's `country_code` can be changed to mismatch its parent** when `parent_location_id` and `type` are both omitted! |
| `parent_location_id` omitted, `type` provided | Loads `existing` via `getOneLocation(locationId, tx)`. If `existing.parent_location` exists (non-root): fetches that parent via `getOneLocation` and calls `validateHierarchy(requestedType, true, parent.type)` — **does NOT check `country_code`** (existing or supplied!) against parent in this branch. If root (`existingParentId` null): `validateHierarchy(requestedType, false)`. | `404` `"The requested location was not found."` if `locationId` missing; `404` `"The requested parent location was not found."` if current parent row missing; `400` parent-type/hierarchy message (e.g. changing a root `country` to `district` → `"A district location requires a parent location."`). |

4. **Repository update (`UpdateLocationsRepository.updateLocation`):**
   - Maps only supplied (`!== undefined`) fields into `changes` (`parent_location_id: null` → `parentLocationId: null`; `latitude`/`longitude` `null` → `null`, else `String(...)`).
   - `Locations.update(changes, { where: { id: locationId }, transaction, returning: true })` — note `where` has **no `deletedAt` filter** (hard-delete table anyway).
   - `affectedCount === 0 || !updatedLocations[0]` → returns `null` → service throws **`404` `LocationNotFoundError`** (`"The requested location was not found."`).
   - Non-`ApplicationError` DB error (unique constraint `(name, type, parent_location_id)`, numeric overflow, FK `parent_location_id` race deletion) → wrapped in **`500` `LocationUpdateError`** (`"Unable to update the location."`). Note unique constraint is **not** `409`.

5. Commits and returns `toUpdateLocationResponse`: `latitude`/`longitude` via `Number(...)` (**numbers or `null`**), `parent_location_id` string or `null`, `type` raw DB value (can be `"city"` on untouched legacy rows).

**Success (`200`):** `message: "Location updated successfully."`

```json
{
  "success": true,
  "message": "Location updated successfully.",
  "data": {
    "id": "8f3c1a2b-9d4e-4f1a-8b2c-123456789abc",
    "name": "Kazanchis",
    "type": "neighborhood",
    "parent_location_id": "30000000-0000-4000-8000-000000000001",
    "country_code": "ET",
    "latitude": 9.0185,
    "longitude": 38.752,
    "created_at": "2026-12-24T10:00:00.000Z",
    "updated_at": "2026-12-24T11:30:00.000Z"
  }
}
```

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | `{}` body, `type: "city"`, `name: ""` or non-null violation on `name`/`type`/`country_code`, non-UUID `location_id`, `country_code` length ≠ 2 |
| 400 | `"A location cannot be its own parent."` | `body.parent_location_id` equals path `location_id` (checked before tx, even if row missing) |
| 400 | `"A country location cannot have a parent location."` | Setting `type: "country"` while location has a parent (and not clearing it in same request), or other parented-country case |
| 400 | `"A <type> location requires a parent location."` | Clearing `parent_location_id` to `null` for non-country, or changing root `type` to non-country |
| 400 | `"A <type> location cannot be a child of a <parentType> location."` | Invalid parent type for effective child type |
| 400 | `"A location cannot be moved under one of its descendants."` | New `parent_location_id` is below `location_id` in its subtree |
| 400 | `"The parent location country code does not match."` | Effective `country_code` differs (case-insensitively) from new parent's `country_code` when parent is supplied |
| 401 | `"Unauthorized"` | Missing session cookie |
| 403 | `"You do not have permission to perform this action."` | Lacking `location.update` (checked first) |
| 404 | `"The requested location was not found."` | `location_id` not found (timing depends on branch in table above) |
| 404 | `"The requested parent location was not found."` | Supplied or current parent `location_id` not found |
| 500 | `"Unable to update the location."` | Duplicate `(name, type, parent_location_id)`, numeric overflow, FK race, DB failure |
| 500 | `"The requested operation could not be completed"` | Expired Redis session cookie |

---

### `DELETE /api/v1/locations/{location_id}`

Hard-deletes a location row (`superadmin` only via `location.delete` in seed). **No pre-fetch:** returns `200` with `{ "deleted": false }` when the UUID does not exist.

- **Authentication:** required (`authenticate`).
- **Middleware order:** `authenticate` → `validate({ params: getOneLocationSchema })` → controller.
- **Path parameters:** `location_id` (string UUID, required, `z.uuid()`).

**Execution sequence (`DeleteLocationsService.deleteLocation`):**

1. `userId` check (`401`) and permission **`location.delete`** (`403` if false — `admin` gets `403` here because seed assigns `location.delete` only to `superadmin`) — **before** opening a transaction.
2. Opens Postgres transaction and calls `DeleteLocationsRepository.deleteLocation` (`Locations.destroy({ where: { id: locationId } })` — hard delete).
3. Repository returns boolean `deleted = affectedCount > 0`. Service returns it **unchanged** and still **commits** the successful transaction even when `deleted` is `false`.
4. Non-`ApplicationError` failure (notably **FK `RESTRICT` / `NO ACTION` violations** from child locations, location requests, user `location_id` references, or listing locations) → rolls back and throws **`500` `LocationDeletionError`** (`"Unable to delete the location."`). There is **no `409` Conflict** mapping for FK restrict errors.

**Success (`200`, deleted):**

```json
{
  "success": true,
  "message": "Location deleted successfully.",
  "data": { "deleted": true }
}
```

**Success (`200`, unknown UUID — nothing deleted):**

```json
{
  "success": true,
  "message": "Location deleted successfully.",
  "data": { "deleted": false }
}
```

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Non-UUID `location_id` |
| 401 | `"Unauthorized"` | Missing session cookie |
| 403 | `"You do not have permission to perform this action."` | Caller lacks `location.delete` (e.g. `admin`, `moderator`, `customer`) |
| 500 | `"Unable to delete the location."` | FK `RESTRICT`/`NO ACTION` blockers (child locations, location requests, referencing users, listing locations), or other DB delete failure |
| 500 | `"The requested operation could not be completed"` | Expired Redis session cookie |

---

## Domain error reference

From `src/domains/locations/errors/location.errors.ts` (`code` is server-only and never serialized):

| Class | Status | Server `code` | Default `message` |
|---|---:|---|---|
| `LocationReadError` | 500 | `LOCATION_READ_FAILED` | `"Unable to retrieve locations."` |
| `LocationCreationError` | 500 | `LOCATION_CREATION_FAILED` | `"Unable to create the location."` |
| `LocationUpdateError` | 500 | `LOCATION_UPDATE_FAILED` | `"Unable to update the location."` |
| `LocationDeletionError` | 500 | `LOCATION_DELETION_FAILED` | `"Unable to delete the location."` |
| `LocationNotFoundError` | 404 | `LOCATION_NOT_FOUND` | `"The requested location was not found."` (parent lookups pass custom `"The requested parent location was not found."`) |
| `LocationCountryCodeMismatchError` | 400 | `LOCATION_COUNTRY_CODE_MISMATCH` | `"The parent location country code does not match."` |
| `InvalidLocationHierarchyError` | 400 | `INVALID_LOCATION_HIERARCHY` | `"The requested parent-child location relationship is invalid."` — **never sent with default text by current services**; all call sites pass a specific custom message (documented above) |

Shared user-domain errors also used: `UnauthorizedError` (`401`, `"Authentication is required."`) and `ForbiddenError` (`403`, `"You do not have permission to perform this action."`).

---

## OpenAPI vs implementation discrepancies

OpenAPI documents all **5** location operations under tag **`Locations`** at matching paths (`/api/v1/locations` GET/POST, `/api/v1/locations/{location_id}` GET/PUT/DELETE).

### Verified consistent items

- **2xx messages:** `"Locations retrieved successfully."`, `"Location retrieved successfully."`, `"Location created successfully."`, `"Location updated successfully."`, `"Location deleted successfully."` all match controller strings via `enum` literals in OpenAPI.
- **Status codes:**
  - `GET /`: `200, 400, 500` — match.
  - `GET /{location_id}`: `200, 400, 500` (no `404`) and `data` typed nullable (`type` includes `"null"` via nullable schema) — matches `200` + `data: null` behavior.
  - `POST`: `201, 400, 401, 403, 404, 500` — match.
  - `PUT`: `200, 400, 401, 403, 404, 500` — match.
  - `DELETE`: `200, 400, 401, 403, 500` (no `404`), `data` `{ deleted: boolean }` — matches `{ deleted: true|false }`.
- **Request schemas:** `POST` required `["name","type","country_code"]`, non-null `parent_location_id` UUID, non-null `latitude`/`longitude` numbers — match Zod. `PUT` OpenAPI body is `anyOf` of 6 variants requiring one of `name`/`type`/`parent_location_id`/`country_code`/`latitude`/`longitude`, with `parent_location_id`, `latitude`, `longitude` typed `["...", "null"]` and others non-null — **exactly matches Zod** (including `{ "parent_location_id": null }` passing). `GET` query params match Zod required/default/enum/min/max rules (`type` enum excludes `city`, `search` `minLength: 1`, `country_code` `minLength: 2, maxLength: 2`).

### Actual discrepancies

1. **Response `type` enum contradiction with legacy `"city"` rows (`GET /`, `GET /{location_id}`, `PUT /{location_id}`):**
   - OpenAPI types `type` in all location response schemas as `{"type": "string", "enum": ["country", "district", "neighborhood"]}` — `"city"` is excluded.
   - Runtime database CHECK constraint allows `'city'`, and **seeded locations include `type: "city"`** (`location.js` seeds Addis Ababa and Nairobi as `city`, with Bole/Westlands districts beneath them).
   - Therefore a valid runtime response on default seeded data (e.g. `GET /api/v1/locations` returning Addis Ababa inside `child_locations`, `GET /api/v1/locations/{addisId}` returning `type: "city"`, or `PUT` renaming a legacy `city` row) **fails OpenAPI response schema validation**. Clients generating strict enums from OpenAPI cannot represent these returned values. (`GET /api/v1/locations` also cannot filter `type=city` because query enum excludes it, though `"city"` nodes still appear in returned trees.)
   - On the write side, `ALLOWED_PARENT_TYPES` still honors `"city"` as a **parent** type (`district` is allowed under `country` or `city`), which is why you can create `district` rows beneath seeded `city` rows (like Addis Ababa) via `POST`/`PUT` even though `"city"` itself is rejected as a `type` by Zod (and is not in `ALLOWED_PARENT_TYPES` as a creatable child type).

2. **Tree depth cap in OpenAPI `GET /api/v1/locations` vs unbounded runtime recursion:**
   - OpenAPI builds `locationNodeSchema` with `buildLocationNodeSchema(2)` (`src/domains/locations/openapi/paths/Get-all-locations.ts`). At `remainingDepth <= 0` it emits `child_locations: z.array(z.object({}).strict()).max(0)` — an empty array with `maxItems: 0`. So OpenAPI allows **at most 3 node levels** (root → child → grandchild, with grandchild `child_locations` forced to `[]`).
   - Runtime SQL CTE and `buildHierarchy` have **no depth limit** (only cycle guard `path` array). Legacy seed data (`country` → `city` → `district`) already sits at depth 3, and creating a `neighborhood` under a `district` that sits under a `city` under a `country` produces **4 node levels** (`country` → `city` → `district` → `neighborhood`), which runtime returns with populated `child_locations` on the depth-3 nodes — violating OpenAPI's `maxItems: 0` constraint.

### Runtime inconsistencies & undocumented semantics (where OpenAPI shapes technically match or cannot express them)

3. **Coordinate JSON type differs between `POST` and `GET`/`PUT` (schema-valid per endpoint, inconsistent for clients):**
   - `POST /locations` returns `latitude`/`longitude` as **strings** (`"9.018500"`) matching OpenAPI's `["string","null"]`.
   - `GET /locations`, `GET /locations/{id}`, and `PUT /locations/{id}` return them as **numbers** (`9.0185`) matching OpenAPI's `["number","null"]`.
   - There is **no single TypeScript type** for a location's coordinates across create vs read/update — OpenAPI models the difference accurately, but integrators must normalize.

4. **`GET /api/v1/locations` `order` and filter semantics are misleading if read naturally from parameter names/descriptions:**
   - OpenAPI documents `order` with description `"Sort direction..."` (`enum ["asc","desc"]`, `default "desc"`). In runtime, `order: "desc"` only selects which root trees appear on the page in descending SQL `root.name` order; **the returned `data` array and every `child_locations` array are always sorted ascending (`localeCompare` by `name`)** by `buildHierarchy`. So `order=desc` never yields descending output order.
   - `parent_location_id` in OpenAPI query is just typed `uuid` — it does **not** filter to children of that parent (like many APIs would); it **re-roots** the tree at that node (so results include that node itself as a root). Unknown anchor UUID returns `200` with `data: []` and `total: 0`, not `404`.
   - Filters (`search`, `type`, `country_code`) prune non-matching nodes except ancestors on the path to matches; `meta.total` counts **matching root trees** (`COUNT(DISTINCT root_id)`), not matching nodes. With no filters, `total` equals the number of root locations (countries in seeded DB, since legacy roots are countries). OpenAPI's `meta.total` description does say `"Total number of matching location roots."` (consistent).

5. **`PUT` loopholes not captured by OpenAPI:**
   - Changing **only `country_code`** (without `parent_location_id` or `type`) skips parent country-code consistency validation, so a child's `country_code` can diverge from its parent's — even though `POST` and parent-move `PUT` enforce matching `country_code` (case-insensitively).
   - Changing `type` only (without `parent_location_id`) validates parent **type** compatibility but **does not validate `country_code`** against the parent either.
   - `country_code` case is never normalized — lowercase `"et"` is stored and later causes case-sensitive `GET` `country_code=ET` filters to miss the row, even though parent-match checks pass.

6. **Error mapping conventions (500 where clients often expect 409, and `NO ACTION`/`CASCADE` side effects):**
   - Unique `(name, type, parent_location_id)` conflicts return **`500` (`"Unable to create the location."` / `"Unable to update the location."`)**, never `409` (OpenAPI lists no `409` for locations — status codes match, but worth calling out for error handling).
   - `DELETE` `500` covers FK-blocked deletions: `ON DELETE RESTRICT` from child `locations.parent_location_id`, `location_requests.parent_location_id`, and `listing_locations.location_id`, and default `ON DELETE NO ACTION` from `users.location_id` — OpenAPI `500` description is generic (`"The location could not be deleted."`), and nothing documents that `shop_locations` rows are instead **silently cascade-deleted** (`ON DELETE CASCADE`) when a location is deleted. Also soft-deleted users' `location_id` values still block location deletion.

