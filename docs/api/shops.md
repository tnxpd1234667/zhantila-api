# Shops API

Covers shop CRUD routes in `src/domains/shops/` (routers `createShops.route.ts`, `getShops.route.ts`, `updateShops.route.ts`, `deleteShops.route.ts`), mounted at **`/api/v1/shops`** in `src/App.ts`. OpenAPI tag: **`Shops`**.

- Related docs: [README (index, conventions, RBAC)](./README.md) · [Shop Follows](./shop-follows.md) (`/api/v1/shops/follows/*`) · [Users](./users.md) (shop flows call `GetUsersService.getOneUser` internally) · [Categories](./categories.md) (categories reference shops)

## Contents

- [Authorization & shared shop shape](#authorization--shared-shop-shape)
- [Shared `getOneShop` lookup flow](#shared-getoneshop-lookup-flow)
- [`POST /api/v1/shops`](#post-apiv1shops)
- [`GET /api/v1/shops`](#get-apiv1shops)
- [`GET /api/v1/shops/{id}`](#get-apiv1shopsid)
- [`PATCH /api/v1/shops/{id}`](#patch-apiv1shopsid)
- [`DELETE /api/v1/shops/{id}`](#delete-apiv1shopsid)
- [Domain error reference](#domain-error-reference)
- [OpenAPI vs implementation discrepancies](#openapi-vs-implementation-discrepancies)

---

## Authorization & shared shop shape

- **Permissions** are checked with `GetPermissionService.getPermission(userId, permission)` against **PostgreSQL** (Redis-cached session `permissions` are not consulted).
- **Middleware on all protected shop routes:** `authenticate` runs **before** `validate`.
  - Missing `zhantila_session` cookie → `401` `{ "success": false, "message": "Unauthorized", "detail": "Authentication is required." }`.
  - Cookie present but Redis session missing/expired → `500` `{ "success": false, "message": "The requested operation could not be completed", "detail": null }`.
- **Permission grants from seed (`rbac.js`):**

| Permission | `customer` | `moderator` | `admin` | `superadmin` | Used in |
|---|:-:|:-:|:-:|:-:|---|
| `shop.create` | — | — | ✓ | ✓ | `POST /api/v1/shops` |
| `shop.read_self` | ✓ | ✓ | ✓ | ✓ | `getOneShop` when caller is `owner_id`; internal caller checks in other flows |
| `shop.read_one` | ✓ | ✓ | ✓ | ✓ | `getOneShop` when caller is **not** `owner_id` |
| `shop.update_self` | ✓ | ✓ | ✓ | ✓ | `PATCH` when changing `display_name`, `description`, or `is_closed` (plus ownership) |
| `shop.status_change` | — | ✓ | ✓ | ✓ | `PATCH` when changing `status` (no ownership required) |
| `shop.delete_self` | ✓ | ✓ | ✓ | ✓ | `DELETE` (plus ownership; also reused by shop-follow unfollow) |
| `user.read_self` (cross-domain) | ✓ | ✓ | ✓ | ✓ | Required on the **caller** by internal `getOneUser` calls in `getOneShop` and `POST` |

> **Public exception:** `GET /api/v1/shops` uses **no** `authenticate` middleware and performs **no** permission checks.

### Database facts (`shops` table)

- `status` has DB CHECK constraint allowing only `'unverified'`, `'verified'`, `'partner'`.
- Soft deletion via nullable `deleted_at` (`deletedAt`); `is_closed` boolean has DB default `false` (overridden to **`true`** by Zod default on create).
- `owner_id` references `users.id` with **`ON DELETE CASCADE`** (`ON UPDATE` per migration). Because users are soft-deleted through the API, deleting a user does not fire the cascade; shops belonging to soft-deleted owners remain in `shops` and still appear in `GET /api/v1/shops` unless filtered.

### Shared shop response mapper

`GetShopsRepository.toShopResponse` (used by `POST`, `GET /`, `GET /:id`) and `toUpdateShopResult` (used by `PATCH /:id`) return the **same field layout**:

| Field | Type | Presence |
|---|---|---|
| `id` | string (UUID) | Always |
| `display_name` | string | Always |
| `description` | string | **Omitted from JSON entirely when `null`/undefined in DB** — never serialized as `"description": null` |
| `status` | `"unverified"` \| `"verified"` \| `"partner"` | Always |
| `is_closed` | boolean | Always |
| `owner_id` | string (UUID) | Always |
| `created_at` | string (ISO date-time) | Always |
| `updated_at` | string (ISO date-time) | Always |

> **`deleted_at` is never returned**, even when `GET /:id?getDeletedShops=true` returns a soft-deleted shop.

---

## Shared `getOneShop` lookup flow

`GetShopsService.getOneShop(userId, shopId, getDeletedShops = false, transaction?)` is called by `GET /:id`, `PATCH /:id`, and `DELETE /:id`. Its exact sequence is:

1. **Caller verification via Users service:** calls `GetUsersService.getOneUser(userId, userId, false, true)` (passing `isSelf = true`, `getDeletedUsers = false`, and not passing a transaction to that lookup).
   - Checks **`user.read_self`** for the caller → `403 ForbiddenError` (`"You do not have permission to perform this action."`) if missing.
   - Queries `users` for `id = userId` AND `deletedAt IS NULL` → `404 UserNotFoundError` (`"No Zhantila account was found for this identity. Please register."`) if the caller is missing or soft-deleted.
   - Repository errors from `getOneUser` are not wrapped in `UserReadError` and escape as generic `500` (`"The requested operation could not be completed"`).
2. **Shop row lookup:** `GetShopsRepository.getOneShop(shopId, getDeletedShops)` (`Shops.findOne` with `deletedAt: null` unless `getDeletedShops` is `true`).
   - Non-`ApplicationError` DB failure here is wrapped in **`500` `ShopReadError`** (`"Unable to retrieve shops."`).
   - Not found → **`404` `ShopNotFoundError`** (`"The requested shop was not found."`).
3. **Shop permission check:** computes `isSelf = (userId === shop.owner_id)` and requires:
   - `shop.read_self` when `isSelf` is `true`, otherwise
   - `shop.read_one` when `isSelf` is `false`.
   - Failure → `403 ForbiddenError`. All seeded roles have both permissions, so with seeded RBAC step 3 never rejects; step 1 (`user.read_self`) and ownership in update/delete are what actually differentiate callers.

Returns `GetOneShopResponse` (snake_case mapper above).

---

### `POST /api/v1/shops`

Creates a shop. Intended for admins (`shop.create`), not self-service onboarding: HTTP controller always calls `createShop(userId, body, undefined, false)` (`isSelf = false`).

- **Authentication:** required (`authenticate` passed at `app.use("/api/v1/shops", authenticate.authenticate, createShopsRoutes(...))`).
- **Middleware order:** `authenticate` → `validate({ body: createShopSchema })` → controller.
- **Permissions:** `shop.create` (seeded `admin`, `superadmin` only). Checked first inside `CreateShopsService.createShop` → `403` if false.

**Request body** (`src/domains/shops/request-schemas/createShop.schema.ts`):

| Field | Type | Required | Default | Constraints / notes |
|---|---|---|---|---|
| `display_name` | string | Yes | — | `.trim().max(255)`. **No `.min(1)`** — `""` or whitespace-only (trims to `""`) is accepted and stored as `""`. |
| `description` | string | No | — | Plain `z.string()` (no max length in Zod; DB column `TEXT`, nullable in DB). **Not nullable in request** — `null` fails Zod with `400`. |
| `status` | string enum | **Yes** | — | `"unverified"` \| `"verified"` \| `"partner"`. No restriction preventing an admin from creating a shop directly with `status: "verified"`. |
| `is_closed` | boolean | No | **`true`** | Zod `.default(true)` **overrides the DB column default `false`**. Omitting `is_closed` creates a closed shop (`is_closed: true`). |
| `owner_id` | string (UUID) | **Yes** | — | `z.uuid()`. **Never validated against `users` in the service.** HTTP sets `isSelf = false`, so any `owner_id` is accepted at the application layer. |

**Execution sequence (`CreateShopsService.createShop`):**

1. `userId` non-empty check → `401 UnauthorizedError` if falsy (normally unreachable after `authenticate`).
2. `shop.create` permission check → `403 ForbiddenError` if missing.
3. `if (isSelf && payload.owner_id !== userId)`: throws `403` `"You cannot create a shop for another user."` — **dead branch over HTTP** because controller passes `isSelf = false`.
4. Opens Postgres transaction:
   - Calls `getUsersService.getOneUser(userId, userId, false, true, transaction)` to verify the **caller** (requires `user.read_self` and non-deleted caller; errors propagate unchanged).
   - Calls `CreateShopsRepository.createShop` to insert the row with the supplied `owner_id` (generates UUID and timestamps).
   - On insert failure:
     - `ApplicationError` → rethrown as-is.
     - Unknown `owner_id` (`users` FK violation) or any other non-`ApplicationError` DB error → wrapped in **`500` `ShopCreationError`** (`"Unable to create the shop."`), transaction rolled back.
   - Soft-deleted `owner_id` **succeeds** (FK only checks row existence in `users`, not `deleted_at`).
5. Commits transaction; controller validates result through `createShopResponse` Zod schema (output parse — strips nothing unexpected here because `description` is optional) and returns `201`.

**Success (`201`):** `message: "Shop created successfully."`

```json
{
  "success": true,
  "message": "Shop created successfully.",
  "data": {
    "id": "b3f1c2d4-1111-4abc-9def-000000000001",
    "display_name": "Lucy Coffee House",
    "description": "Specialty coffee and pastries",
    "status": "unverified",
    "is_closed": true,
    "owner_id": "7d9e2c10-1234-4abc-8def-0123456789ab",
    "created_at": "2026-12-21T10:00:00.000Z",
    "updated_at": "2026-12-21T10:00:00.000Z"
  }
}
```

(If created without `description`, the `description` key is absent from `data`.)

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Missing `display_name`/`status`/`owner_id`, invalid `status` enum, non-UUID `owner_id`, `null` `description`, non-boolean `is_closed` |
| 401 | `"Unauthorized"` / `"Authentication is required."` | Missing session cookie (`message: "Unauthorized"`) / falsy `userId` reaching service (`message: "Authentication is required."`) |
| 403 | `"You do not have permission to perform this action."` | Caller lacks `shop.create`, or lacks `user.read_self` during internal caller verification |
| 404 | `"No Zhantila account was found for this identity. Please register."` | Caller's own `users` row is missing or soft-deleted (`UserNotFoundError`) |
| 500 | `"Unable to create the shop."` | Nonexistent `owner_id` FK violation, other DB insert error, or non-`ApplicationError` failure inside the `try` block — including DB errors during the internal `getOneUser` caller lookup (wrapped by `CreateShopsService` catch) |
| 500 | `"The requested operation could not be completed"` | Expired Redis session cookie, `getPermission` DB error before `try`, or `sequelize.transaction()` failure before `try` |

---

### `GET /api/v1/shops`

Public paginated list of **non-soft-deleted** shops. Despite accepting `limit` and `page` query parameters, returns a **plain array** in `data` with **no `meta`** (no `total` count is computed — repo uses `findAll`, not `findAndCountAll`).

- **Authentication:** **none** (public). `createGetShopsRoutes` does **not** attach `authenticate` to `GET /`. Sending an expired `zhantila_session` cookie does **not** cause `500` here because auth middleware never runs.
- **Middleware order:** `validate({ query: getAllShopsSchema })` → controller. No permission checks.

**Query parameters** (`getAllShopsSchema`):

| Parameter | Type | Required | Default | Constraints / notes |
|---|---|---|---|---|
| `limit` | integer (string coerced) | **Yes** | — | `1` to `100`. Offset = `(page - 1) * limit`. |
| `page` | integer (string coerced) | **Yes** | — | `>= 1`. |
| `order` | `"asc"` \| `"desc"` | No | `"desc"` | Sort direction on `shops.created_at` (`ASC`/`DESC` in SQL). |
| `owner_id` | string (UUID) | No | — | Exact match on `shops.owner_id` (snake_case query key, mapped to `ownerId` in service/repository). |
| `status` | `"unverified"` \| `"verified"` \| `"partner"` | No | — | Exact match on `shops.status`. |
| `is_closed` | `"true"` \| `"false"` | No | — | Boolean string preprocess. Only exact `"true"` or `"false"` accepted. |

Always applies `where.deletedAt = null`.

**Success (`200`):** `message: "Shops retrieved successfully."` — `data` is an array (empty array `[]` when no matches or page past end; HTTP 200 either way).

```json
{
  "success": true,
  "message": "Shops retrieved successfully.",
  "data": [
    {
      "id": "b3f1c2d4-1111-4abc-9def-000000000001",
      "display_name": "Lucy Coffee House",
      "status": "unverified",
      "is_closed": true,
      "owner_id": "7d9e2c10-1234-4abc-8def-0123456789ab",
      "created_at": "2026-12-21T10:00:00.000Z",
      "updated_at": "2026-12-21T10:00:00.000Z"
    }
  ]
}
```

(The example shop has `description = null` in DB, so `description` is omitted.)

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Missing `limit`/`page`, `limit > 100`, `page < 1`, non-UUID `owner_id`, invalid `status`/`order`/`is_closed` |
| 500 | `"Unable to retrieve shops."` | DB failure in `getAllShops` (wrapped in `ShopReadError` by `GetShopsService.getAllShops`) |

---

### `GET /api/v1/shops/{id}`

Fetches a single shop by UUID. Requires authentication.

- **Authentication:** required — `authenticate` attached directly on the route inside `createGetShopsRoutes`.
- **Middleware order:** `authenticate` → `validate({ params: getOneShopSchema.pick({ id: true }), query: getOneShopSchema.pick({ getDeletedShops: true }) })` → controller.

**Path parameters:**

| Name | Type | Required | Constraints |
|---|---|---|---|
| `id` | string (UUID) | Yes | `z.uuid()`. Non-UUID → `400 Validation error` (e.g. `GET /api/v1/shops/follows` hits this route with `id = "follows"` and returns `400`, not follow data). |

**Query parameters:**

| Name | Type | Required | Default | Notes |
|---|---|---|---|---|
| `getDeletedShops` | `"true"` \| `"false"` | No | `false` | CamelCase. `"true"` disables the `deletedAt: null` filter so soft-deleted shops can be returned. `user.read_self`/`shop.read_*` checks still apply. |

**Behavior:** runs the [shared `getOneShop` lookup flow](#shared-getoneshop-lookup-flow) with `getDeletedShops` from query. Ownership is **not** required to read a shop (non-owners pass `shop.read_one`, which all roles hold). There is no `shop.is_closed` or `shop.status` visibility filter — unverified or closed shops are readable by any authenticated caller.

**Success (`200`):** `message: "Shop retrieved successfully."` — `data` uses the shared shop mapper (`description` omitted when `null`; `deleted_at` never present even for soft-deleted results).

```json
{
  "success": true,
  "message": "Shop retrieved successfully.",
  "data": {
    "id": "b3f1c2d4-1111-4abc-9def-000000000001",
    "display_name": "Lucy Coffee House",
    "description": "Specialty coffee and pastries",
    "status": "verified",
    "is_closed": false,
    "owner_id": "7d9e2c10-1234-4abc-8def-0123456789ab",
    "created_at": "2026-12-21T10:00:00.000Z",
    "updated_at": "2026-12-22T08:30:00.000Z"
  }
}
```

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Non-UUID `id` or `getDeletedShops` other than `"true"`/`"false"` |
| 401 | `"Unauthorized"` | Missing session cookie |
| 403 | `"You do not have permission to perform this action."` | Caller lacks `user.read_self` (step 1 of `getOneShop`) or `shop.read_self`/`shop.read_one` (step 3) |
| 404 | `"No Zhantila account was found for this identity. Please register."` | Caller's own `users` row is missing or soft-deleted |
| 404 | `"The requested shop was not found."` | Shop UUID not found, or shop is soft-deleted and `getDeletedShops=false` |
| 500 | `"Unable to retrieve shops."` | DB failure querying `shops` (`ShopReadError`) |
| 500 | `"The requested operation could not be completed"` | Expired Redis session cookie, or DB error inside `getOneUser` lookup |

---

### `PATCH /api/v1/shops/{id}`

Updates shop fields with **field-dependent authorization**: `status` changes use `shop.status_change` (no ownership required), while other fields require shop ownership + `shop.update_self`. Mixed payloads must satisfy **both** paths.

- **Authentication:** required (`authenticate` on route in `createUpdateShopsRoutes`).
- **Middleware order:** `authenticate` → `validate({ params: getOneShopSchema.pick({ id: true }), body: updateShopSchema })` → controller.

**Path parameters:** `id` (string UUID, required, `z.uuid()`).

**Request body** (`updateShopSchema`):

| Field | Type | Required | Constraints / notes |
|---|---|---|---|
| `display_name` | string | Optional* | `.trim().min(1).max(255)`. |
| `description` | string | Optional* | `z.string()` (non-null). Empty string `""` allowed. **Cannot be cleared to `null`** — sending `"description": null` fails Zod with `400`. Omitting it leaves existing value unchanged. |
| `status` | `"unverified"` \| `"verified"` \| `"partner"` | Optional* | Status transitions are unrestricted (any enum value → any other). |
| `is_closed` | boolean | Optional* | JSON boolean. |

\* At least one field required: refine message `"At least one field must be provided."` with `path: ["display_name"]`. Unknown keys are stripped before the refine — sending only `{"foo": 1}` fails as `{}`.

**Execution sequence (`UpdateShopsService.updateShop`):**

1. Retrieves shop via **`getOneShop(userId, shopId)`** (with `getDeletedShops` defaulting to `false`):
   - Caller must be non-deleted and hold `user.read_self` (else `403`/`404 UserNotFoundError`).
   - Shop must exist and **not be soft-deleted** (else `404 ShopNotFoundError`) — you cannot PATCH a soft-deleted shop.
   - Caller must hold `shop.read_self` (owner) or `shop.read_one` (non-owner) (else `403`).
2. If `payload.status !== undefined`: checks **`shop.status_change`** → `403` if false (no ownership check on this branch). Seeded `customer` fails here; `moderator`/`admin`/`superadmin` pass.
3. If `display_name`, `description`, or `is_closed` is present (`!== undefined`):
   - Requires `shop.owner_id === userId` → otherwise **`403 ForbiddenError`** (even an `admin` or `superadmin` cannot edit another owner's `display_name`).
   - Checks **`shop.update_self`** → `403` if false.
4. Opens Postgres transaction (or uses supplied external one internally) and calls `UpdateShopsRepository.updateShop`:
   - Updates only supplied columns (`displayName`, `description`, `status`, `isClosed`) with `returning: true` where `id = shopId`. Note `updatedAt` is set by Sequelize `Model.update`.
   - If repo returns `null` (`affectedCount === 0` / no row — e.g. row deleted concurrently): throws **`404 ShopNotFoundError`**.
   - Non-`ApplicationError` DB failure → **`500 ShopUpdateError`** (`"Unable to update the shop."`).
5. Commits; controller returns `200` with `toUpdateShopResult` shape (`description` omitted if `null`).

**Success (`200`):** `message: "Shop updated successfully."`

```json
{
  "success": true,
  "message": "Shop updated successfully.",
  "data": {
    "id": "b3f1c2d4-1111-4abc-9def-000000000001",
    "display_name": "Lucy Coffee House (Bole)",
    "status": "verified",
    "is_closed": false,
    "owner_id": "7d9e2c10-1234-4abc-8def-0123456789ab",
    "created_at": "2026-12-21T10:00:00.000Z",
    "updated_at": "2026-12-23T11:12:13.000Z"
  }
}
```

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | `{}` body, unknown-only keys, `display_name: ""`, `description: null`, invalid `status`/`is_closed`, non-UUID `id` |
| 401 | `"Unauthorized"` | Missing session cookie |
| 403 | `"You do not have permission to perform this action."` | Failing `getOneShop` permission checks; non-owner passing `status` (`shop.status_change` missing); non-owner editing `display_name`/`description`/`is_closed`; lacking `shop.update_self`; caller lacking `user.read_self` |
| 404 | `"The requested shop was not found."` | Shop missing, soft-deleted, or update matched 0 rows |
| 404 | `"No Zhantila account was found for this identity. Please register."` | Caller user row missing or soft-deleted |
| 500 | `"Unable to update the shop."` | Non-`ApplicationError` DB failure during update |
| 500 | `"Unable to retrieve shops."` | DB failure during the initial `getOneShop` lookup |
| 500 | `"The requested operation could not be completed"` | Expired Redis session cookie |

---

### `DELETE /api/v1/shops/{id}`

Soft-deletes a shop by setting `shops.deleted_at`. Does not cascade to `listings`, `shop_follows`, or `categories` rows (those tables are not touched by this flow).

- **Authentication:** required (`authenticate` on route in `createDeleteShopsRoutes`).
- **Middleware order:** `authenticate` → `validate({ params: getOneShopSchema.pick({ id: true }) })` → controller.
- **Path parameters:** `id` (string UUID, required, `z.uuid()`).
- **Permissions & ownership (checked in this exact order in `DeleteShopsService.deleteShop`):**
  1. **`getOneShop(userId, shopId)`** with `getDeletedShops = false`:
     - Caller `user.read_self` check and non-deleted caller (`403` / `404 UserNotFoundError`).
     - Shop must exist and be non-deleted → otherwise **`404 ShopNotFoundError`** (so a second DELETE of an already-deleted shop returns `404`, not `{ deleted: false }` or `200`).
     - `shop.read_self` (owner) or `shop.read_one` (non-owner) check.
  2. **Ownership check:** `if (shop.owner_id !== userId) throw new ForbiddenError()` → **`403`** for non-owners, **even superadmins**.
  3. **Permission check:** `shop.delete_self` (all roles) → `403` if missing.
  4. Opens transaction → `DeleteShopsRepository.deleteShop` sets `deleted_at = new Date()` where `id = shopId` and `deletedAt: null`. Returns boolean `deleted` (`false` only if the row disappeared between steps 1 and 4 — committed as `200` with `deleted: false` in that race). Non-`ApplicationError` failure → **`500 ShopDeletionError`** (`"Unable to delete the shop."`).
- **No role weight hierarchy is checked.** Ownership is the only resource-level gate.

**Success (`200`):** `message: "Shop deleted successfully."`

```json
{
  "success": true,
  "message": "Shop deleted successfully.",
  "data": {
    "deleted": true
  }
}
```

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Non-UUID `id` |
| 401 | `"Unauthorized"` | Missing session cookie |
| 403 | `"You do not have permission to perform this action."` | Not the shop owner (including admin/SA), missing `shop.delete_self`, missing `user.read_self`, or failing `getOneShop` read permission |
| 404 | `"The requested shop was not found."` | Shop missing or already soft-deleted |
| 404 | `"No Zhantila account was found for this identity. Please register."` | Caller user row missing or soft-deleted |
| 500 | `"Unable to delete the shop."` | DB failure during soft-delete update |
| 500 | `"Unable to retrieve shops."` / `"The requested operation could not be completed"` | DB error during initial read / expired Redis session |

---

## Domain error reference

From `src/domains/shops/errors/shop.errors.ts` (server-side `code` values are never serialized to clients):

| Class | Status | Server `code` | Default `message` |
|---|---:|---|---|
| `ShopCreationError` | 500 | `SHOP_CREATION_FAILED` | `"Unable to create the shop."` |
| `ShopNotFoundError` | 404 | `SHOP_NOT_FOUND` | `"The requested shop was not found."` |
| `ShopReadError` | 500 | `SHOP_READ_FAILED` | `"Unable to retrieve shops."` |
| `ShopUpdateError` | 500 | `SHOP_UPDATE_FAILED` | `"Unable to update the shop."` |
| `ShopDeletionError` | 500 | `SHOP_DELETION_FAILED` | `"Unable to delete the shop."` |

Reused cross-domain errors (from `src/domains/users/errors/user.errors.ts`):

| Class | Status | `message` |
|---|---:|---|
| `UnauthorizedError` | 401 | `"Authentication is required."` |
| `ForbiddenError` | 403 | `"You do not have permission to perform this action."` (or custom `"You cannot create a shop for another user."` when `isSelf=true`, unreachable over HTTP) |
| `UserNotFoundError` | 404 | `"No Zhantila account was found for this identity. Please register."` |

---

## OpenAPI vs implementation discrepancies

OpenAPI documents all **5** shop operations under tag **`Shops`** (`/api/v1/shops` GET/POST, `/api/v1/shops/{id}` GET/PATCH/DELETE). No shop operation is missing from OpenAPI.

### Verified consistent items (no discrepancy)

- **Success messages:** all `2xx` `message` literals match controller strings (`"Shop created successfully."`, `"Shops retrieved successfully."`, `"Shop retrieved successfully."`, `"Shop updated successfully."`, `"Shop deleted successfully."`).
- **Response `data` shapes:** `POST`/`GET`/`PATCH` `data` have `required: ["id","display_name","status","is_closed","owner_id","created_at","updated_at"]` with `description` optional (`type: "string"`) — this matches the runtime omission of `description` when `null`. `DELETE` `data` is `{ deleted: boolean }` (`required: ["deleted"]`), matching `{ deleted: true }`.
- **`POST` request body:** `display_name` has `maxLength: 255` and no `minLength` (matches Zod allowing `""`); `status` enum `["unverified","verified","partner"]` required; `owner_id` UUID required; **`is_closed` has `default: true`** in OpenAPI (matches Zod default overriding DB default `false`).
- **`PATCH` request body:** OpenAPI uses **`anyOf`** with 4 variants requiring `display_name`, `description`, `status`, or `is_closed` respectively (matches the Zod at-least-one-field refine). `display_name` `minLength: 1`/`maxLength: 255` and non-null `description` `type: "string"` match Zod.
- **`GET /api/v1/shops` query & response:** OpenAPI marks `limit` and `page` required (no defaults), `order` default `"desc"`, `is_closed` boolean query schema (Zod requires `"true"`/`"false"` string; standard OpenAPI boolean query coercion accepts `true`/`false`), and `200` `data` is `type: "array"` with no `meta` — matches runtime. Status codes `200,400,500` match.

### Discrepancies and undocumented runtime behaviors

1. **`POST /api/v1/shops` `owner_id` is not validated the way integrators may assume:**
   - OpenAPI documents `404` with description `"The authenticated user was not found."` (caller lookup) and `500` `"The shop could not be created."`. That `404` description is **accurate for a missing/soft-deleted caller user row** (`getOneUser` throws `UserNotFoundError`), but it does **not** cover `owner_id` problems.
   - At runtime **`owner_id` is never looked up in `users`**: a nonexistent `owner_id` triggers a PostgreSQL foreign-key violation on insert → **`500` `"Unable to create the shop."`** (not `404` or `400`), while a **soft-deleted `owner_id`** **succeeds** (`201`). Nothing in the OpenAPI `owner_id` field description warns that arbitrary or soft-deleted owners are accepted.

2. **`GET /api/v1/shops` pagination is unpaginated in shape (consistent schema, surprising contract):**
   - OpenAPI correctly types `data` as an array with no `meta`, so there is no schema contradiction — however, clients must compute paging from array length (a short page means last page only if no concurrent inserts, and `total` is unavailable). OpenAPI description calls parameters "per page" but does not state `meta.total` is absent.

3. **Hidden cross-domain permission dependency (`user.read_self`) on `GET/PATCH/DELETE /shops/{id}` and `POST /shops`:**
   - OpenAPI declares only `sessionCookie` security and generic `403` descriptions (`"The user is not allowed to ..."`).
   - Runtime additionally requires the caller to hold `user.read_self` and have a non-deleted `users` row (via `GetUsersService.getOneUser`), even for an `admin` with `shop.read_one` or `superadmin` with `shop.create`. With seeded RBAC all four roles have `user.read_self`, so this only surfaces with custom RBAC rows or a soft-deleted caller (soft-deleted caller gets `404` `"No Zhantila account was found..."` even on `POST /shops` and `DELETE /shops/:id` — OpenAPI `DELETE` `404` description says `"The shop was not found."`, whereas the `404` body `message` at runtime can instead be `"No Zhantila account was found for this identity. Please register."`).

4. **`PATCH /api/v1/shops/{id}` cannot clear `description` and hides soft-delete state:**
   - OpenAPI and Zod both disallow `description: null` in the PATCH body (consistent), and `description` is omitted from responses when `null` (consistent) — meaning **there is no API way to clear a non-null `description` back to empty/unset**: sending `""` stores empty string `""` (which then appears as `"description": ""`), and `null` is rejected with `400`.
   - `GET /shops/{id}?getDeletedShops=true` can return soft-deleted shops (OpenAPI documents `getDeletedShops` and `200`), but `data` has no `deleted_at` field, so clients cannot tell from the payload that the shop is soft-deleted.

5. **Authorization rules not derivable from OpenAPI security metadata:**
   - `PATCH` distinguishes `status` (any `moderator`+ via `shop.status_change`, regardless of ownership) from profile fields (owner only + `shop.update_self`), and mixed bodies need both.
   - `DELETE` is strictly owner-only (`owner_id === userId` checked **before** `shop.delete_self`), so even a `superadmin` gets `403` trying to delete someone else's shop despite holding `shop.delete_self`. OpenAPI's generic `403` `"The user is not allowed to delete this shop."` is status-compatible but does not describe these rules.
