# Location Requests API

Covers user-submitted location requests in `src/domains/location-requests/`, mounted at **`/api/v1/location-requests`** in `src/App.ts`. OpenAPI tag: **`Location Requests`**.

- Related docs: [README (index, conventions, RBAC)](./README.md) · [Locations](./locations.md) (parent lookups and hierarchy contrast) · [Users](./users.md) (`requested_by_user_id` references users)

## Contents

- [Domain overview, permissions & data model](#domain-overview-permissions--data-model)
- [Three different response shapes](#three-different-response-shapes)
- [`POST /api/v1/location-requests`](#post-apiv1location-requests)
- [`GET /api/v1/location-requests`](#get-apiv1location-requests)
- [`GET /api/v1/location-requests/{location_request_id}`](#get-apiv1location-requestslocation_request_id)
- [`PATCH /api/v1/location-requests/{location_request_id}`](#patch-apiv1location-requestslocation_request_id)
- [`DELETE /api/v1/location-requests/{location_request_id}`](#delete-apiv1location-requestslocation_request_id)
- [Domain error reference](#domain-error-reference)
- [OpenAPI vs implementation discrepancies](#openapi-vs-implementation-discrepancies)

---

## Domain overview, permissions & data model

A **location request** is a user proposal for a new country/city/district/neighborhood. All **5 endpoints require authentication** (`authenticate` runs before `validate` on every route). Requests are stored in `location_requests` and are **hard-deleted** (`LocationRequests.destroy`), never soft-deleted.

- **Status lifecycle at runtime:**
  - Created rows are always forced to `status: "pending"` (client cannot choose initial status).
  - `status` can only be changed to `"pending"` | `"confirmed"` | `"rejected"` by callers holding **`location_request.update`** (`admin`, `superadmin` in seed).
  - **No side effects on `locations`:** setting `status: "confirmed"` only updates the `location_requests.status` column. It does **not** insert a row into `locations`, link a created location ID back, or notify anyone.
  - Requesters with `location_request.update_self` (all seeded roles) can edit their own request's `requested_name`, `requested_type`, `parent_location_id`, `country_code`, `latitude`, and `longitude` **regardless of its current `status`** — including requests already `confirmed` or `rejected` (the service never checks current `status` for self-updates, nor resets `status` to `pending` on edit). They **cannot** change `status` itself: including `status` in the body without `location_request.update` throws a custom `403` (`"You do not have permission to change the request status."`).

### Permissions from seed (`rbac.js`)

| Permission | `customer` | `moderator` | `admin` | `superadmin` | Enforced where |
|---|:-:|:-:|:-:|:-:|---|
| `location_request.create` | ✓ | ✓ | ✓ | ✓ | `POST /` |
| `location_request.read_all` | — | — | ✓ | ✓ | `GET /` (bypasses self-only restriction) |
| `location_request.read_one` | — | — | ✓ | ✓ | `GET /:id` (bypasses owner + `read_self` check, after existence check) |
| `location_request.read_self` | ✓ | ✓ | ✓ | ✓ | `GET /` self path, `GET /:id` self path, and **indirectly in `DELETE /:id` self path** |
| `location_request.update` | — | — | ✓ | ✓ | `PATCH /:id` (update any request and/or set `status`) |
| `location_request.update_self` | ✓ | ✓ | ✓ | ✓ | `PATCH /:id` when lacking `location_request.update` (own requests only, non-`status` fields) |
| `location_request.delete` | — | — | — | ✓ | `DELETE /:id` (delete any request without ownership/read pre-checks) |
| `location_request.delete_self` | ✓ | ✓ | ✓ | ✓ | `DELETE /:id` when lacking `location_request.delete` (own requests only, plus internal read gate) |

### Table columns & constraints (`location_requests`)

- `id` UUID PK; `requested_name` `VARCHAR(255)` NOT NULL; `requested_type` `VARCHAR(30)` NOT NULL with DB CHECK `('country', 'city', 'district', 'neighborhood')` (**includes `'city'`**, unlike `/api/v1/locations` write Zod schemas); `status` enum/column `('pending', 'confirmed', 'rejected')` (default `'pending'` in service payload).
- `parent_location_id` UUID nullable → FK `locations.id` **`ON DELETE RESTRICT`** (`ON UPDATE CASCADE`).
- `requested_by_user_id` UUID nullable → FK `users.id` **`ON DELETE SET NULL`** (`ON UPDATE` cascade per migration). Always set to creator's `userId` on create; in practice never becomes `NULL` via HTTP because users are **soft-deleted** (`users` rows aren't removed by `DELETE /users`), but DB column is nullable and TS interfaces disagree with each other about nullability (see below).
- `country_code` `CHAR(2)` NOT NULL; `latitude`/`longitude` `DECIMAL(9,6)` nullable (no range checks; >3 integer digits causes numeric overflow → `500`); `created_at`/`updated_at` timestamps.
- **No unique constraint on `(requested_name, requested_type, country_code)`** — duplicate open requests with identical names are allowed (no `409`).

### Shared validation & cross-domain helpers

- `country_code`: `z.string().length(2)` — no trimming or case normalization. Parent `country_code` comparison uses `.toUpperCase()` on both sides (case-insensitive check, caller's casing stored).
- **No hierarchy validation on location requests:** unlike `/api/v1/locations` (`ALLOWED_PARENT_TYPES`), location-request create/update **never** checks whether `requested_type` is compatible with the parent location's `type` and **never** requires a parent for non-countries or forbids a parent for countries. You can submit `requested_type: "country"` with a `parent_location_id`, or `requested_type: "neighborhood"` with no parent. Only **parent existence** (when non-null `parent_location_id` is given) and **`country_code` match** are checked.
- **Enrichment lookups used in `GET` responses:**
  - `parent_location` object `{ id, name } | null`: list endpoint resolves via `GetLocationsService.getLocationsByIds(ids, tx)` (batched `Locations.findAll` on `id IN (...)`, attributes `id`, `name`, DB error → `500` `LocationReadError` `"Unable to retrieve locations."`); single-get endpoint resolves via `getOneLocation(parentId, tx)`. If a non-null `parent_location_id` does not resolve to a row in the lookup result (the FK is `ON DELETE RESTRICT`, so this implies an out-of-band data anomaly), `parent_location` maps to `null`.
  - `requested_by_user` object `{ id, display_name } | null`: resolved via `GetUsersService.getPublicProfilesByIds` which queries `Users.findAll` with attributes `id, displayName` and **no `deletedAt` filter** (DB error → `500` `UserReadError` `"Unable to retrieve users."`). Therefore requests from **soft-deleted users** still embed `requested_by_user: { id, display_name }`.

---

## Three different response shapes

`location-requests` uses **three distinct `data` field layouts** — one for `POST`, one shared by `GET` list & `GET` single, and one for `PATCH`. (OpenAPI models each operation's schema separately and matches all three — see comparison section.)

| Field concept | `POST` (`201` `data`) | `GET /` items & `GET /:id` `data` | `PATCH` (`200` `data`) |
|---|---|---|---|
| `id` | string UUID | string UUID | string UUID |
| `requested_name` | string | string | string |
| `requested_type` | enum (`country`/`city`/`district`/`neighborhood`) | same | same |
| Parent reference | **`parent_location`**: **string UUID \| null** | **`parent_location`**: **`{ id, name }` \| null** | **`parent_location_id`**: **string UUID \| null** (key name changes!) |
| `country_code` | string | string | string |
| `latitude` / `longitude` | **number \| null** (`Number(...)` conversion) | **number \| null** | **number \| null** |
| `status` | string (`"pending"` on create) | string | string |
| Creator user ID | **`requested_by_user`**: **string UUID \| null** (raw UUID string under a nested-object-sounding key!) | **`requested_by_user_id`**: string \| null **AND** **`requested_by_user`**: **`{ id, display_name }` \| null** | **`requested_by_user_id`**: string (non-null in OpenAPI/TS type, nullable in DB) — **no `requested_by_user` object** |
| `created_at`, `updated_at` | **Absent** | **Present** (ISO strings) | **Present** (ISO strings) |

---

### `POST /api/v1/location-requests`

Creates a location request with `status: "pending"`.

- **Authentication:** required (`authenticate` → `validate({ body: createLocationRequestSchema })` → controller).
- **Permissions:** `location_request.create` (all seeded roles).

**Request body** (`createLocationRequestSchema`):

| Field | Type | Required | Constraints |
|---|---|---|---|
| `requested_name` | string | **Yes** | `.trim().min(1).max(255)`. |
| `requested_type` | `"country"` \| `"city"` \| `"district"` \| `"neighborhood"` | **Yes** | Includes **`"city"`**. |
| `parent_location_id` | string (UUID) | No | `z.uuid().optional()` — **not nullable** (`null` fails Zod `400`; omit key for no parent). |
| `country_code` | string | **Yes** | `length(2)` exact chars (case preserved). |
| `latitude` | number | No | `z.number()` non-null (`null` fails Zod; omit for NULL). |
| `longitude` | number | No | `z.number()` non-null. |

**Exact execution sequence (`CreateLocationRequestsService.createLocationRequest`):**

1. `userId` non-empty (`401 UnauthorizedError`), then `location_request.create` permission (`403 ForbiddenError` if missing).
2. Opens Postgres transaction; inside `try`:
   - If `payload.parent_location_id` is truthy:
     - Fetches parent via `getLocationsService.getOneLocation(parent_location_id, activeTransaction)`.
     - Parent missing → throws **`404` `LocationNotFoundError`** with message **`"The requested parent location was not found."`** (rethrown unchanged as `ApplicationError`).
     - Checks `parent.country_code.toUpperCase() !== payload.country_code.toUpperCase()` → **`400` `LocationCountryCodeMismatchError`** (`"The parent location country code does not match."`).
     - **No parent-type or required-parent checks.**
   - Calls `createLocationRequestsRepository.createLocationRequest` with `status: "pending"`, `requested_by_user_id: userId`, `parent_location_id: payload.parent_location_id` (stored as `?? null`), coordinates converted `String(...)` or `null`.
3. On error inside `try`: rolls back (if service owns transaction); rethrows `ApplicationError` unchanged; wraps any other error in **`500` `LocationRequestCreationError`** (`"Unable to create the location request."`).

**Success (`201`):** `message: "Location request created successfully."` — `data` has **no timestamps**, `parent_location` is a **UUID string** (not an object), and `requested_by_user` is a **UUID string**.

```json
{
  "success": true,
  "message": "Location request created successfully.",
  "data": {
    "id": "c1d2e3f4-aaaa-4bbb-8ccc-000000000001",
    "requested_name": "Lemi Kura",
    "requested_type": "district",
    "parent_location": "20000000-0000-4000-8000-000000000001",
    "country_code": "ET",
    "latitude": 9.005,
    "longitude": 38.82,
    "status": "pending",
    "requested_by_user": "7d9e2c10-1234-4abc-8def-0123456789ab"
  }
}
```

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Missing `requested_name`/`requested_type`/`country_code`, invalid `requested_type`, `parent_location_id: null` or non-UUID, `country_code` length ≠ 2, `latitude: null` |
| 400 | `"The parent location country code does not match."` | Supplied `country_code` (case-insensitive) differs from parent's `country_code` |
| 401 | `"Unauthorized"` | Missing session cookie |
| 403 | `"You do not have permission to perform this action."` | Lacking `location_request.create` |
| 404 | `"The requested parent location was not found."` | `parent_location_id` UUID has no row in `locations` |
| 500 | `"Unable to retrieve locations."` | DB error fetching parent location (`LocationReadError` from `GetLocationsService`) |
| 500 | `"Unable to create the location request."` | DB failure inserting request (overflow, FK race, connection error) |
| 500 | `"The requested operation could not be completed"` | Expired Redis session cookie |

---

### `GET /api/v1/location-requests`

Paginated list of location requests, with `read_all` vs self-only branching.

- **Authentication:** required (`authenticate` → `validate({ query: getAllLocationRequestsSchema })` → controller).

**Query parameters** (`getAllLocationRequestsSchema`):

| Parameter | Type | Required | Default | Constraints / filter |
|---|---|---|---|---|
| `limit` | integer (string coerced) | **Yes** | — | `1` to `100`. |
| `page` | integer (string coerced) | **Yes** | — | `>= 1`. Offset = `(page - 1) * limit`. |
| `order` | `"asc"` \| `"desc"` | No | `"desc"` | Passed as `order: [["createdAt", order]]` to Sequelize (`created_at` ASC/DESC). |
| `search` | string | No | — | `.trim().min(1)`. `requestedName` `Op.iLike` `%search%` (case-insensitive substring). |
| `requested_type` | `"country"` \| `"city"` \| `"district"` \| `"neighborhood"` | No | — | Exact match on `requested_type` (`"city"` allowed). |
| `parent_location_id` | string (UUID) | No | — | Exact match on `parent_location_id` (`z.uuid()`). |
| `requested_by_user_id` | string (UUID) | No | — | Exact match on `requested_by_user_id` (`z.uuid()`). |
| `status` | `"pending"` \| `"confirmed"` \| `"rejected"` | No | — | Exact match on `status`. |
| `country_code` | string | No | — | `length(2)` — case-sensitive DB equality on `country_code`. |

**Authorization logic (`GetLocationRequestsService.getAllLocationRequests`) — exact order:**

1. `userId` non-empty check → `401` if falsy.
2. Checks permission **`location_request.read_all`** (`isReadAll`):
   - If `!isReadAll` (e.g. `customer`, `moderator`):
     - Requires **`payload.requested_by_user_id` to be supplied AND strictly equal to `userId`**:
       `if (!payload.requested_by_user_id || payload.requested_by_user_id !== userId) throw new ForbiddenError()` → **`403`**.
     - Then checks permission **`location_request.read_self`** → `403` if false.
   - So a `customer` calling `GET /location-requests?limit=10&page=1` **without `requested_by_user_id`** gets **`403`**, and even with their own ID they must hold `location_request.read_self`. Also note passing another user's ID gets `403` even though the filter would have been overridden anyway.
3. Builds `repositoryPayload` with `requested_by_user_id: isReadAll ? payload.requested_by_user_id : userId` (forces `userId` for self callers).
4. Queries repository `findAndCountAll` inside `try/catch`:
   - `meta = { page, limit, total: count }`.
   - Collects distinct parent IDs and requester IDs from page rows, batches `getLocationsByIds` and `getPublicProfilesByIds`, and maps `parent_location` to `{ id, name }` or `null` (also `null` when row's `parent_location_id` is null) and `requested_by_user` to `{ id, display_name }` or `null` (keyed by `requested_by_user_id` non-null check and map lookup).
   - Error handling: `ApplicationError` rethrown unchanged (including `LocationReadError` or `UserReadError` from enrichment lookups — **note `LocationReadError` has status 500 and message `"Unable to retrieve locations."`**, and `UserReadError` `"Unable to retrieve users."`); other non-`ApplicationError` failures wrapped in **`500` `LocationRequestReadError`** (`"Unable to retrieve location requests."`).

**Success (`200`):** `message: "Location requests retrieved successfully."`, `data` is `{ data: [...], meta }` (`meta` inside `data`).

```json
{
  "success": true,
  "message": "Location requests retrieved successfully.",
  "data": {
    "data": [
      {
        "id": "c1d2e3f4-aaaa-4bbb-8ccc-000000000001",
        "requested_name": "Lemi Kura",
        "requested_type": "district",
        "parent_location": {
          "id": "20000000-0000-4000-8000-000000000001",
          "name": "Addis Ababa"
        },
        "country_code": "ET",
        "latitude": 9.005,
        "longitude": 38.82,
        "status": "pending",
        "requested_by_user_id": "7d9e2c10-1234-4abc-8def-0123456789ab",
        "requested_by_user": {
          "id": "7d9e2c10-1234-4abc-8def-0123456789ab",
          "display_name": "Selam Tesfaye"
        },
        "created_at": "2026-12-24T10:00:00.000Z",
        "updated_at": "2026-12-24T10:00:00.000Z"
      }
    ],
    "meta": { "page": 1, "limit": 10, "total": 1 }
  }
}
```

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Missing `limit`/`page`, `limit > 100`, non-UUID `parent_location_id`/`requested_by_user_id`, invalid enum, `country_code` length ≠ 2, `search: ""` |
| 401 | `"Unauthorized"` | Missing session cookie |
| 403 | `"You do not have permission to perform this action."` | Caller lacks `location_request.read_all` and either omitted `requested_by_user_id`, passed another user's ID, or lacks `location_request.read_self` |
| 500 | `"Unable to retrieve location requests."` | DB failure in `location_requests` query |
| 500 | `"Unable to retrieve locations."` / `"Unable to retrieve users."` | DB failure in batch parent or profile enrichment |
| 500 | `"The requested operation could not be completed"` | Expired Redis session cookie |

---

### `GET /api/v1/location-requests/{location_request_id}`

Fetches one location request with nested `{ id, name }` parent and `{ id, display_name }` user objects.

- **Authentication:** required (`authenticate` → `validate({ params: getOneLocationRequestSchema })` → controller).
- **Path parameters:** `location_request_id` (string UUID, required, `z.uuid()`).

**Authorization & existence check order (`getOneLocationRequest`) — noteworthy `404`/`403` ordering:**

1. `userId` check (`401`).
2. Computes `isReadOne = await getPermission(userId, "location_request.read_one")` (`admin`/`superadmin` `true`, others `false`) — result stored, **not yet thrown on**.
3. Inside `try`: fetches row via repository `getOneLocationRequest(location_request_id, tx)`:
   - **`!request` → throws `404` `LocationRequestNotFoundError` (`"The requested location request was not found."`) FIRST**, before checking ownership or `read_self`. So a `customer` probing random UUIDs can distinguish **existing but unauthorized IDs (`403`)** from **nonexistent IDs (`404`)**.
4. If `!isReadOne` (caller lacks `location_request.read_one`):
   - Checks ownership: `if (!request.requested_by_user_id || request.requested_by_user_id !== userId) throw new ForbiddenError()` → **`403`**.
   - Checks `getPermission(userId, "location_request.read_self")` → false → **`403`**.
   - (`ApplicationError` thrown inside `try` is rethrown unchanged by `catch`.)
5. Enriches `parent_location` (if `parent_location_id` is non-null, fetches via `getOneLocation(request.parent_location_id, transaction)` and maps non-null result to `{ id: parent.id, name: parent.name }`; if `parent_location_id` is null or the fetch returns `null`, `parent_location` is `null`) and `requested_by_user` (via `getPublicProfilesByIds([request.requested_by_user_id])` if non-null → `{ id, display_name }` or `null`). Returns the **same item shape as `GET /` list items** (`requested_by_user_id` plus `requested_by_user` object plus timestamps).

**Success (`200`):** `message: "Location request retrieved successfully."` — `data` identical structure to single element of `GET /` `data.data` (see JSON example there).

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Non-UUID `location_request_id` |
| 401 | `"Unauthorized"` | Missing session cookie |
| 403 | `"You do not have permission to perform this action."` | Request exists, caller lacks `read_one`, and (request belongs to someone else OR caller lacks `read_self`) |
| 404 | `"The requested location request was not found."` | ID does not exist — returned **even to callers who lack `read_one`** |
| 500 | `"Unable to retrieve location requests."` | DB failure reading request or non-AppError enrichment failure |
| 500 | `"Unable to retrieve locations."` / `"Unable to retrieve users."` | DB failure enriching parent or user |
| 500 | `"The requested operation could not be completed"` | Expired Redis session cookie |

---

### `PATCH /api/v1/location-requests/{location_request_id}`

Updates fields on a location request. Authorization splits between `location_request.update` (any request, may set `status`) and `location_request.update_self` (own requests, non-`status` fields only).

- **Authentication:** required (`authenticate` → `validate({ params: getOneLocationRequestSchema, body: updateLocationRequestSchema })` → controller).
- **Path parameters:** `location_request_id` (string UUID, required, `z.uuid()`).

**Request body** (`updateLocationRequestSchema`):

| Field | Type | Nullable in body? | Notes |
|---|---|---|---|
| `requested_name` | string | No | `.trim().min(1).max(255)`. |
| `requested_type` | `"country"` \| `"city"` \| `"district"` \| `"neighborhood"` | No | Includes `"city"`. |
| `parent_location_id` | string (UUID) | **Yes** (`null` clears) | `z.uuid().nullable().optional()`. Explicit `null` counts toward at-least-one-field and clears parent without a parent lookup. |
| `country_code` | string | No | `length(2)`. |
| `latitude` | number | **Yes** (`null` clears) | `z.number().nullable().optional()`. |
| `longitude` | number | **Yes** (`null` clears) | `z.number().nullable().optional()`. |
| `status` | `"pending"` \| `"confirmed"` \| `"rejected"` | No | Only settable by callers with `location_request.update`. |

At-least-one-field refine: checks `!== undefined` on any of the 7 fields → `{ "parent_location_id": null }` or `{ "latitude": null }` **passes**. `{}` or unknown-only keys fail `400` with `detail: [{ "path": "requested_name", "message": "At least one field must be provided." }]`. Unknown keys stripped before refine.

**Exact check sequence (`UpdateLocationRequestsService.updateLocationRequest`):**

| Step | Check | Failure result |
|---:|---|---|
| 1 | `userId` non-empty | `401` `"Authentication is required."` |
| 2 | Compute `isUpdateAny = getPermission(userId, "location_request.update")` | DB error here propagates (outside `try` — generic 500) |
| 3 | If `!isUpdateAny`: **first** if `payload.status !== undefined` throw `ForbiddenError` with custom message **`"You do not have permission to change the request status."`** — runs **before** checking request existence or ownership (even if `status` equals the current status, e.g. sending `status: "pending"` on an already-pending request fails with `403`!) | `403` `"You do not have permission to change the request status."` |
| 4 | If `!isUpdateAny`: check `location_request.update_self` permission | `403` default `"You do not have permission to perform this action."` |
| 5 | Open transaction; inside `try` fetch `existing = getOneLocationRequest(id, tx)` | `!existing` → `404` `"The requested location request was not found."` |
| 6 | If `!isUpdateAny`: ownership check `!existing.requested_by_user_id \|\| existing.requested_by_user_id !== userId` | `403` default `ForbiddenError` |
| 7 | If `payload.parent_location_id !== undefined && payload.parent_location_id !== null`: fetch parent via `getOneLocation` → missing → `LocationNotFoundError("The requested parent location was not found.")`; compare `parent.country_code` vs `(payload.country_code ?? existing.country_code)` case-insensitively | `404` `"The requested parent location was not found."` or `400` `"The parent location country code does not match."` (`ApplicationError`s rethrown unchanged) |
| 8 | `updateLocationRequestsRepository.updateLocationRequest(id, payload, tx)` updates only supplied fields (`latitude`/`longitude` → `String(...)` or `null`, `parent_location_id: null` → `parentLocationId: null`, `status` if given). `!updatedRequest` → `LocationRequestNotFoundError` | `404` if row disappeared; non-`ApplicationError` → `500` `"Unable to update the location request."` |
| 9 | Commit & return `updatedRequest` | `200` |

**Subtle validation gaps in `PATCH` (and `POST`):**
- **No parent-type hierarchy check** (e.g., can set `requested_type: "country"` while also sending `parent_location_id`, or clear `parent_location_id` on a `"district"`).
- **`country_code` changed alone skips parent check:** like `locations` PUT, `if (payload.parent_location_id !== undefined && payload.parent_location_id !== null)` means sending **only** `country_code` (without `parent_location_id` in the body) never re-validates against the existing `parent_location_id` — a request attached to an `ET` parent can have its `country_code` changed to `"KE"`!
- Self-service (`update_self`) callers can edit fields of requests in **any `status`** (`pending`, `confirmed`, or `rejected`); there is no restriction to `status === "pending"`.

**Success (`200`):** `message: "Location request updated successfully."` — `data` uses `parent_location_id` and `requested_by_user_id` keys (see shape table).

```json
{
  "success": true,
  "message": "Location request updated successfully.",
  "data": {
    "id": "c1d2e3f4-aaaa-4bbb-8ccc-000000000001",
    "requested_name": "Lemi Kura Sub-city",
    "requested_type": "district",
    "parent_location_id": "20000000-0000-4000-8000-000000000001",
    "country_code": "ET",
    "latitude": 9.005,
    "longitude": 38.82,
    "status": "confirmed",
    "requested_by_user_id": "7d9e2c10-1234-4abc-8def-0123456789ab",
    "created_at": "2026-12-24T10:00:00.000Z",
    "updated_at": "2026-12-24T12:00:00.000Z"
  }
}
```

(`status` is `"confirmed"` in example when updated by an admin/superadmin.)

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | `{}` body, invalid enum/UUID/`country_code`, non-null violation on non-nullable fields |
| 400 | `"The parent location country code does not match."` | Parent supplied (non-null) and effective `country_code` mismatches |
| 401 | `"Unauthorized"` | Missing session cookie |
| 403 | `"You do not have permission to change the request status."` | Caller lacks `location_request.update` and included `status` key in body (checked before 404/ownership) |
| 403 | `"You do not have permission to perform this action."` | Caller lacks `location_request.update_self`, or (lacking `location_request.update`) is not the request owner |
| 404 | `"The requested location request was not found."` | ID missing (self/updatable caller path) — non-`update` callers passing `status` get `403` first even on nonexistent IDs |
| 404 | `"The requested parent location was not found."` | Non-null `parent_location_id` supplied does not exist |
| 500 | `"Unable to update the location request."` | DB failure during update (overflow, FK race, connection error) |
| 500 | `"The requested operation could not be completed"` | Expired Redis session cookie |

---

### `DELETE /api/v1/location-requests/{location_request_id}`

Hard-deletes a location request. Returns a **bare boolean** in `data`, and has **divergent behavior for `location_request.delete` holders vs self-service callers** on nonexistent IDs.

- **Authentication:** required (`authenticate` → `validate({ params: getOneLocationRequestSchema })` → controller).
- **Path parameters:** `location_request_id` (string UUID, required, `z.uuid()`).

**Exact execution sequence (`DeleteLocationRequestsService.deleteLocationRequest`):**

1. `userId` non-empty (`401`).
2. Computes `isDeleteAny = await getPermissionService.getPermission(userId, "location_request.delete")` (seed: **`superadmin` only**; note `admin` does **not** have `location_request.delete` — `admin` only has `location_request.update`!). Outside `try` — DB error here propagates unwrapped (generic 500).
3. Opens transaction; inside `try`:
   - **If `!isDeleteAny` (e.g. `customer`, `moderator`, or `admin`!):**
     1. Calls `this.getLocationRequestsService.getOneLocationRequest(userId, locationRequestId, activeTransaction)` **internally**:
        - Nonexistent ID → throws **`404` `LocationRequestNotFoundError`** (`"The requested location request was not found."`).
        - Because this internal call runs `getOneLocationRequest`'s read gate, the caller must **also** satisfy `location_request.read_one` **or** (`owner` + `location_request.read_self`)! A user with `delete_self` but without `read_self` fails `403` here before `delete_self` is checked. (All seeded roles with `delete_self` — `customer`, `moderator` — do have `read_self`, so with seeded RBAC owners pass.)
     2. Explicit ownership check: `if (!locationRequest.requested_by_user_id || locationRequest.requested_by_user_id !== userId) throw new ForbiddenError()` → `403` (normally already caught inside `getOneLocationRequest` unless caller had `read_one`).
     3. Permission **`location_request.delete_self`** check → `403` if false.
   - Calls `deleteLocationRequestsRepository.deleteLocationRequest(location_requestId, activeTransaction)` → `LocationRequests.destroy({ where: { id } })` hard delete, returns `affectedCount > 0`.
   - Commits transaction **regardless** of whether `deleted` is `true` or `false`.
   - Error handling: rolls back if service owns tx; rethrows `ApplicationError` unchanged (so 403/404 and enrichment `LocationReadError`/`UserReadError` propagate); wraps non-`ApplicationError` failures in **`500` `LocationRequestDeletionError`** (`"Unable to delete the location request."`).

**Result matrix for unknown/nonexistent UUID:**

| Caller role (seeded grants) | Result on nonexistent `location_request_id` |
|---|---|
| `superadmin` (has `location_request.delete`) | **`200`** `{ "success": true, "message": "Location request deleted successfully.", "data": false }` |
| `admin` (has `location_request.read_all`, `read_one`, `update`, **no** `location_request.delete`) | Goes through `!isDeleteAny` branch → internal `getOneLocationRequest` finds nothing → **`404`** `"The requested location request was not found."` |
| `customer` / `moderator` (self-service) | **`404`** `"The requested location request was not found."` (via internal read lookup) |

**Success (`200`):** `message: "Location request deleted successfully."`, `data` is a **plain boolean**.

```json
{
  "success": true,
  "message": "Location request deleted successfully.",
  "data": true
}
```

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Non-UUID `location_request_id` |
| 401 | `"Unauthorized"` | Missing session cookie |
| 403 | `"You do not have permission to perform this action."` | Self-path: deleting someone else's request, or lacking `location_request.read_self`/`location_request.delete_self` (note `admin` lacks `location_request.delete` but holds `read_one` — `admin` deleting someone else's request fails the explicit ownership check at step 3.2 with `403`!) |
| 404 | `"The requested location request was not found."` | Non-`location_request.delete` caller (including `admin`) deleting nonexistent ID |
| 500 | `"Unable to delete the location request."` | DB hard-delete failure |
| 500 | `"The requested operation could not be completed"` | Expired Redis session cookie |

> **Role permission trap worth highlighting:** `admin` has `location_request.update`, `read_all`, `read_one` and `location_request.delete` is **superadmin-only** in seed. So an `admin` can moderate (`status: "confirmed"`/`"rejected"`) any request via `PATCH`, but **cannot delete another user's request via `DELETE`** — `admin` falls into the self-service branch and hits `403` on ownership. Only `superadmin` can delete arbitrary requests (and then `DELETE` never returns `404`, only `200` with `data: true` or `data: false`).

---

## Domain error reference

From `src/domains/location-requests/errors/locationRequest.errors.ts` (`code` is server-only):

| Class | Status | Server `code` | Default `message` |
|---|---:|---|---|
| `LocationRequestNotFoundError` | 404 | `LOCATION_REQUEST_NOT_FOUND` | `"The requested location request was not found."` |
| `LocationRequestCreationError` | 500 | `LOCATION_REQUEST_CREATION_FAILED` | `"Unable to create the location request."` |
| `LocationRequestReadError` | 500 | `LOCATION_REQUEST_READ_FAILED` | `"Unable to retrieve location requests."` |
| `LocationRequestUpdateError` | 500 | `LOCATION_REQUEST_UPDATE_FAILED` | `"Unable to update the location request."` |
| `LocationRequestDeletionError` | 500 | `LOCATION_REQUEST_DELETION_FAILED` | `"Unable to delete the location request."` |

Errors imported and reused from **Locations** and **Users** domains:

| Class (module) | Status | `message` | Trigger here |
|---|---:|---|---|
| `LocationNotFoundError` (`locations/errors/location.errors.ts`) | 404 | `"The requested parent location was not found."` (custom message always passed by LR services) | Parent lookup returns `null` on `POST`/`PATCH` |
| `LocationCountryCodeMismatchError` (`locations/errors/location.errors.ts`) | 400 | `"The parent location country code does not match."` | Case-insensitive mismatch with parent `country_code` on `POST`/`PATCH` |
| `LocationReadError` (`locations/errors/location.errors.ts`) | 500 | `"Unable to retrieve locations."` | DB failure inside `getOneLocation` / `getLocationsByIds` lookups |
| `UnauthorizedError` (`users/errors/user.errors.ts`) | 401 | `"Authentication is required."` | Falsy `userId` |
| `ForbiddenError` (`users/errors/user.errors.ts`) | 403 | `"You do not have permission to perform this action."` or custom `"You do not have permission to change the request status."` | Permission/ownership gates |
| `UserReadError` (`users/errors/user.errors.ts`) | 500 | `"Unable to retrieve users."` | DB failure inside `getPublicProfilesByIds` on `GET` |

---

## OpenAPI vs implementation discrepancies

OpenAPI documents all **5** operations under tag **`Location Requests`** at matching paths (`/api/v1/location-requests` GET/POST and `/api/v1/location-requests/{location_request_id}` GET/PATCH/DELETE).

### Verified consistent items

- **Success `message` literals:** all match controller strings (`"Location request created successfully."`, `"Location requests retrieved successfully."`, `"Location request retrieved successfully."`, `"Location request updated successfully."`, `"Location request deleted successfully."`).
- **Status codes per operation:**
  - `POST`: `201, 400, 401, 403, 404, 500` — all reachable and consistent.
  - `GET /`: `200, 400, 401, 403, 500` (no `404`) — matches.
  - `GET /{location_request_id}`: `200, 400, 401, 403, 404, 500` — matches.
  - `PATCH`: `200, 400, 401, 403, 404, 500` — matches.
  - `DELETE`: `200, 400, 401, 403, 404, 500` — all codes are reachable at runtime (though which callers can get `404` depends on `location_request.delete` — see below).
- **Request schemas:** `POST` required `["requested_name","requested_type","country_code"]`, `requested_type` enum includes `"city"`, non-null `parent_location_id`, non-null `latitude`/`longitude` numbers — match Zod. `GET` query params have `limit` and `page` `required: true` and matching optional filters/defaults — match Zod. `PATCH` uses `anyOf` of 7 variants requiring one of the 7 fields (all 7 properties present on each variant) — matches Zod's refine including nullable `parent_location_id`/`latitude`/`longitude`.
- **Response `data` required lists match runtime keys for all three shapes:**
  - `POST` `required: ["id","requested_name","requested_type","parent_location","country_code","latitude","longitude","status","requested_by_user"]` — exact match (`parent_location` `["string","null"]`, `requested_by_user` `["string","null"]`).
  - `GET` (list item and single) `required: ["id","requested_name","requested_type","parent_location","country_code","latitude","longitude","status","requested_by_user_id","requested_by_user","created_at","updated_at"]` — exact match (`parent_location` nullable object `{ id, name }`, `requested_by_user` nullable object `{ id, display_name }`).
  - `PATCH` `required: ["id","requested_name","requested_type","parent_location_id","country_code","latitude","longitude","status","requested_by_user_id","created_at","updated_at"]` — matches runtime keys (nullability caveat on `requested_by_user_id` below).
  - `DELETE` `data` typed `boolean` — matches.

### Discrepancies and contract hazards (mostly runtime design issues OpenAPI mirrors or underspecifies)

1. **`PATCH` `requested_by_user_id` typed non-null `string` vs nullable DB column:**
   - OpenAPI (and `UpdateLocationRequestResponse` TS interface) type `PATCH` `data.requested_by_user_id` as `{"type": "string"}` and list it in `required`, whereas the DB column is `allowNull: true` with `ON DELETE SET NULL` (and `POST`/`GET` schemas correctly use `["string","null"]`).
   - Over normal HTTP traffic this never diverges because create always sets `requested_by_user_id` to caller's UUID and user deletion is soft-delete (never triggers `ON DELETE SET NULL`). Only direct SQL user hard-deletion could produce `NULL` that violates the `PATCH`/OpenAPI non-null string type. Similarly `PATCH` `parent_location_id` uses `["string","null"]` (consistent).

2. **`DELETE` `404` is unreachable for `superadmin` (`location_request.delete` holders):**
   - OpenAPI lists `404` with description `"The requested location request was not found."` on `DELETE`, implying deleting a missing ID yields `404`.
   - In runtime, `superadmin` (the only role with `location_request.delete` in seed, and the primary role expected to clean up requests) **skips all existence lookups** and always gets **`200`** with `data: true` (found & deleted) or `data: false` (nothing deleted). Only callers **without** `location_request.delete` (`admin`, `moderator`, `customer`) can receive `404` — and only for IDs they fail to read as nonexistent. OpenAPI descriptions do not distinguish these two caller classes.

3. **`GET /{location_request_id}` `404` vs `403` information-leak order:**
   - For callers without `location_request.read_one`, nonexistent UUIDs return `404` while existing-but-unowned UUIDs return `403` (existence check happens before permission/ownership enforcement). OpenAPI lists both codes with generic descriptions and does not document this distinction.

4. **`403` error message varies on `PATCH` (two distinct `ForbiddenError` messages):**
   - Non-`update` callers sending `status` receive `"You do not have permission to change the request status."` (and receive it even when the target request doesn't exist — before `404`).
   - Other authorization failures use default `"You do not have permission to perform this action."`.
   - Both fit OpenAPI's generic `message: string` schema and `403` status (so not schema-invalid), and OpenAPI's `403` description (`"The authenticated user lacks permission to update this location request."`) is prose only.

5. **Cross-endpoint field layout inconsistency (accurately modeled per-operation in OpenAPI, hazardous for shared client types):**
   - `POST` returns `parent_location` and `requested_by_user` as **UUID strings** and omits timestamps; `GET` returns `parent_location` and `requested_by_user` as **objects** (and adds `requested_by_user_id`); `PATCH` renames the parent key to `parent_location_id`, drops `requested_by_user` object, and returns timestamps. A client reusing one `LocationRequest` interface across endpoints will misread these fields. All three OpenAPI operation schemas individually describe what runtime returns.

6. **Unconstrained domain values & hierarchy gaps not visible in OpenAPI:**
   - `requested_type: "city"` is accepted here (matching OpenAPI enum and contrasting `/locations` where `city` is rejected by request schemas yet returned by responses).
   - No parent-type hierarchy enforcement on create/update (a `"country"` request can have `parent_location_id` and a `"district"` request can have `parent_location_id: null` — both pass OpenAPI schemas and runtime).
   - `country_code` can be updated alone without checking against `parent_location_id`'s country code, and `country_code` case is never normalized.
   - Self-service updates (`update_self`) are permitted regardless of current request `status` (a user can rename a `confirmed` request without resetting its status to `pending`), and confirming a request via `status: "confirmed"` does **not** create a location — behavior not described by OpenAPI summaries/descriptions beyond generic CRUD wording.
