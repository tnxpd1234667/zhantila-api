# Categories API

> **NOT IN OPENAPI — and not in `AGENTS.md`.**
> This entire domain (**5 HTTP operations**) is mounted at runtime under `/api/v1/categories` in `src/App.ts`, but is **completely absent** from `docs/openapi3.x.json` and therefore from Swagger UI at `/api-docs`. `OpenAPIRegistry` never registers a categories document. `AGENTS.md` also omits the categories domain. This document is verified directly from the route, middleware, Zod schema, controller, service, repository, migration, and seeder code.

- Base path: `/api/v1/categories`
- Mount order in `src/App.ts` (`/api/v1/categories`): create routes → get routes → update routes → delete routes. None of the four `app.use` calls attach `authenticate` at the mount level; each route file applies its own middleware.
- Related docs: [README (index, conventions, RBAC)](./README.md) · [Shops](./shops.md) · [Users](./users.md)

## Contents

- [Domain overview](#domain-overview)
- [Database model and invariants](#database-model-and-invariants)
- [Authorization summary](#authorization-summary)
- [Request and response conventions](#request-and-response-conventions)
- [Endpoints](#endpoints)
  - [`POST /api/v1/categories/create`](#post-apiv1categoriescreate)
  - [`GET /api/v1/categories/get`](#get-apiv1categoriesget)
  - [`GET /api/v1/categories/get/{id}`](#get-apiv1categoriesgetid)
  - [`PATCH /api/v1/categories/update/{id}`](#patch-apiv1categoriesupdateid)
  - [`DELETE /api/v1/categories/delete/{id}`](#delete-apiv1categoriesdeleteid)
- [Domain error reference](#domain-error-reference)
- [OpenAPI vs implementation discrepancies](#openapi-vs-implementation-discrepancies)

## Domain overview

A **category** groups listings and is either:

- a **public platform category**: `is_public = true`, `shop_id = NULL` (**creatable by any authenticated user**, since all four seeded roles hold `category.create`, but only renameable/deletable by `admin`/`superadmin` via `category.update` / `category.delete`), or
- a **private shop category**: `is_public = false`, `shop_id = <shop UUID>` (owned by a shop and managed by that shop's owner).

A third combination — **`is_public = false` with `shop_id = NULL` ("private platform category") — is impossible in PostgreSQL** because of the table CHECK constraint `categories_public_shop_check`. Several code paths nevertheless attempt to query or insert exactly that combination and fail (either silently returning `[]` or throwing a `500` CHECK-constraint error).

### URL design

Routes use **verb-based paths**, not standard REST resource paths:

| HTTP method | Full path | Auth middleware | Validation |
|---|---|---|---|
| `POST` | `/api/v1/categories/create` | `authenticate` | `validate({ body: createCategorySchema })` |
| `GET` | `/api/v1/categories/get` | `optionalAuthenticate` (inline in `getCategories.route.ts`) | `validate({ query: getAllCategoriesSchema })` |
| `GET` | `/api/v1/categories/get/{id}` | **None** (fully public, no auth middleware at all) | `validate({ params: getOneCategorySchema })` |
| `PATCH` | `/api/v1/categories/update/{id}` | `authenticate` | `validate({ params: getOneCategorySchema, body: updateCategorySchema })` |
| `DELETE` | `/api/v1/categories/delete/{id}` | `authenticate` | `validate({ params: getOneCategorySchema })` |

Inside `getCategories.route.ts`, `GET /get/:id` is registered **before** `GET /get`; they do not collide because `/get` is an exact segment match and `/get/:id` requires a second segment.

`optionalAuthenticate` behavior (defined inline in `src/domains/categories/routes/getCategories.route.ts`):
- No `zhantila_session` cookie → calls `next()` immediately with no user attached (request is anonymous).
- `zhantila_session` cookie present → delegates to the full shared `authenticate` middleware. A stale/expired session cookie therefore fails with the standard `401`/`500` session error instead of falling back to anonymous access.

## Database model and invariants

Model: `src/Infrastructure/postgres-sequelize/models/Categories.ts` (`Categories`, table `categories`). Created by migration `20261201000000-create-listings-schema.js`.

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | `UUID` | No | `gen_random_uuid()` | Primary key; service supplies `randomUUID()`. |
| `name` | `VARCHAR(255)` | No | — | **Not unique** (not globally, not per shop). Duplicate names never produce `409`. |
| `is_public` | `BOOLEAN` | No | `false` | DB default `false`; Zod also defaults `is_public` to `false`. |
| `shop_id` | `UUID` | Yes | `NULL` | FK → `shops.id`, `ON UPDATE CASCADE`, **`ON DELETE SET NULL`**. Never updatable through the API. |
| `created_by` | `UUID` | Yes | `NULL` | FK → `users.id`, `ON UPDATE CASCADE`, **`ON DELETE SET NULL`**. Set to the creator's `userId` on insert; **never returned** in API responses. |
| `created_at` | `TIMESTAMPTZ` | No | `now()` | Returned as ISO-8601 string in JSON. |
| `updated_at` | `TIMESTAMPTZ` | No | `now()` | Updated by Sequelize on row update. Returned as ISO-8601 string. |
| `deleted_at` | `TIMESTAMPTZ` | Yes | `NULL` | **Soft delete** column. `DELETE` sets `deleted_at`; rows are not physically removed. |

- **CHECK constraint `categories_public_shop_check`:** `(is_public = true AND shop_id IS NULL) OR (is_public = false AND shop_id IS NOT NULL)`.
  - Consequence for FK `ON DELETE SET NULL`: a hard database-level delete of a shop that still has a private category would set `shop_id = NULL` on an `is_public = false` row and **violate the CHECK constraint**, aborting the hard delete. Over HTTP this is avoided because shop deletion is soft (`shops.deleted_at`), not hard.
  - Consequence for API reads: any query combining `isPublic: false` and `shopId: null` matches **zero rows**.
- Indexes: non-unique indexes on `(is_public, created_at)` (`categories_is_public_created_at`) and `(shop_id, created_at)` (`categories_shop_id_created_at`). No unique indexes beyond the primary key.
- All listing-side foreign keys that reference `categories` (`listings.category_id`) use `ON DELETE SET NULL` and are not triggered by soft deletion.

## Authorization summary

Authorization is enforced in the **service layer** via `GetPermissionService.getPermission(userId, permission)` (PostgreSQL role permissions), plus **shop ownership checks** (`shop.owner_id === userId` / `shop.ownerId === userId`) for shop categories.

| Permission / rule | `customer` (C) | `moderator` (M) | `admin` (A) | `superadmin` (SA) | Where enforced |
|---|:-:|:-:|:-:|:-:|---|
| `category.create` | ✓ | ✓ | ✓ | ✓ | `POST /create` **only** when `is_public = true` and `shop_id` omitted (**all four roles hold it**) |
| Shop ownership + `getOneShop` checks | ✓ | ✓ | ✓ | ✓ | `POST /create` when `shop_id` is supplied (`category.create` is **not** checked; even admins must own the shop) |
| Anonymous allowed | — | — | — | — | `GET /get` when `shop_id` given (private shop categories!) or `is_public=true`; `GET /get/{id}` (always anonymous) |
| `category.read_all` | — | — | ✓ | ✓ | `GET /get` fallback (`is_public` false/omitted and no `shop_id`) — always returns `[]` |
| `category.update` | — | — | ✓ | ✓ | `PATCH /update/:id` when `is_public` present in body, or when target category currently has `is_public = true` and `is_public` omitted |
| Shop ownership (no permission string) | ✓ | ✓ | ✓ | ✓ | `PATCH /update/:id` when `is_public` omitted and target category currently has `is_public = false` (**strict owner, even admins fail on others' shops**) |
| `category.delete` | — | — | ✓ | ✓ | `DELETE /delete/:id` when `category.is_public` true (or `shop` association missing) |
| Shop ownership (no permission string) | ✓ | ✓ | ✓ | ✓ | `DELETE /delete/:id` for private shop categories (**strict owner, even admins fail on others' shops**) |

**Seeded but never-checked `category.*` permissions (8 of 12):**
`category.delete_self_shop`, `category.make_public`, `category.read_all_public`, `category.read_all_self_shop`, `category.read_one`, `category.read_one_public`, `category.read_one_self_shop`, `category.update_self_shop`.

Notably:
- Shop owners can rename and delete their shop's categories **without** `category.update_self_shop` or `category.delete_self_shop` (all four roles hold the seeded shop permissions, but category shop-ownership branches check **no category permission at all**).
- `category.make_public` is never checked — turning a category public (where permitted) only checks `category.update` and `existing.shop === null`, and is broken in the public→private direction (see [PATCH](#patch-apiv1categoriesupdateid)).

Cross-domain permission side effects:
- Creating a category with `shop_id` calls `GetShopsService.getOneShop(userId, shop_id)` (`shop_id` branch of `POST /create`), which internally calls `GetUsersService.getOneUser(userId, userId, false, true)` requiring **`user.read_self`** on the caller, and **`shop.read_self`** (owner path) or **`shop.read_one`** (non-owner path) on the shop. All seeded roles hold all of these, so owners pass; a hypothetical role missing one gets `403` here.
- Seeded grant source (`src/Infrastructure/postgres-sequelize/seeding/data/rbac.js`):
  - `CUSTOMER_PERMISSIONS` includes `category.create` plus 6 unused category permissions; `MODERATOR_ONLY_PERMISSIONS` adds none.
  - `ADMIN_ONLY_PERMISSIONS` adds `category.make_public` (unused), `category.read_one` (unused), `category.read_all`, `category.update`, and `category.delete`.
  - Consequently `customer` and `moderator` each hold 7 of the 12 category permissions (1 used: `category.create`), and `admin`/`superadmin` hold all 12 (4 used: `category.create`, `category.read_all`, `category.update`, `category.delete`).
- Listing private categories by `shop_id` (`GET /get?shop_id=...`) calls `GetShopsService.getShopsByIds([shop_id])` — a **repository-only batch fetch with no permission checks and no `user.read_self` check**, filtering only `!candidate.deletedAt`.

## Request and response conventions

- **Success envelope:**
  - Single/mutation responses: `{ "success": true, "message": "<message>", "data": ... }` — except `DELETE`, which has **no `data` key**.
  - List response (`GET /get`): `{ "success": true, "message": "categories selected successfully", "data": [...], "meta": { "page", "limit", "total" } }` — **`meta` is a top-level sibling of `data`**, unlike users/location-requests which nest `meta` inside `data` and shops/locations which return a plain array or hierarchy.
- **Controllers do not run Zod response validation** — response schemas under `response-schemas/` are TypeScript interfaces only. Every field returned by the service is serialized verbatim (`Date` values become ISO-8601 strings).
- **Three distinct item layouts across endpoints:**

| Endpoint group | Fields in each category object |
|---|---|
| `POST /create` and `PATCH /update/:id` | `id`, `name`, `is_public`, **`shop_id`** (`string \| null`), `created_at`, `updated_at` (no `shop` object, no `created_by`) |
| `GET /get/{id}` | `id`, `name`, `is_public`, **`shop`** (`{ id, display_name } \| null`), `created_at`, `updated_at` (no `shop_id` key, no `created_by`) |
| `GET /get` | `id`, `name`, `is_public`, **`shop`** (`{ id, display_name } \| null`), `created_at`, `updated_at` — **same shape as `GET /get/{id}`**, but `shop` is populated **only** in the `shop_id` query branch (see below) |
| `DELETE /delete/:id` | **No `data` key at all** |

- **Success `message` strings are lowercase with no trailing period** (unlike users/shops/locations/location-requests):
  - `POST` → `"category created successfully"` (`201`)
  - `GET /get` → `"categories selected successfully"` (`200`)
  - `GET /get/{id}` → `"category selected successfully"` (`200`)
  - `PATCH` → `"category updated successfully"` (`200`)
  - `DELETE` → `"category removed successfully"` (`200`)
- **Timestamps:** ISO-8601 strings in JSON responses.
- **Soft delete filtering:** all category queries and mutations filter `deletedAt: null`, so soft-deleted categories return `404` and are never listed. Shop soft-delete filtering varies by path and is called out per endpoint.

## Endpoints

### `POST /api/v1/categories/create`

Creates a public platform category (**any authenticated user** under seeded RBAC — `category.create` is granted to all four roles) or a private shop category (**shop owner only**).

**Authentication & middleware:** `authenticate` → `validate({ body: createCategorySchema })` → controller.

**Request body (`application/json`):**

| Field | Type | Required | Default | Rules |
|---|---|---|---|---|
| `name` | string | Yes | — | Trimmed, `min(1)`, `max(255)`. `""` or whitespace-only fails after trimming. |
| `is_public` | boolean | No | **`false`** | JSON boolean (not string). Defaults to `false` — omitting it without `shop_id` causes a `500` CHECK violation (see below). |
| `shop_id` | string (UUID) | No | — | UUID string. Presence switches the flow to "private shop category" mode. |

- **Zod cross-field refine:** allows `shop_id` only when `is_public` is `false`. Violation returns:
  ```json
  {
    "success": false,
    "message": "Validation error",
    "detail": [
      { "path": "is_public", "message": "is_public must be false when shop_id is provided." }
    ]
  }
  ```
- Unknown body fields are stripped by Zod (`created_by` cannot be spoofed; `id` cannot be supplied).

**Exact check sequence (`CreateCategoriesService.createCategory`):**
1. Controller: `userId` present (guaranteed by `authenticate`, else `401` `"Authentication is required."`); `req.validated.body` present (else fallback `400` `ApplicationError` `"Invalid request body."`, code `INVALID_BODY` — unreachable after `validate`).
2. Service: `if (!userId)` → `401` `UnauthorizedError`. `isPublic = payload.is_public ?? false` (`payload.is_public` is always set by Zod default).
3. Branch before opening transaction (all outside `try` — thrown `ApplicationError`s pass through; unexpected DB errors here become generic `500` `"The requested operation could not be completed"`):
   - **If `payload.shop_id !== undefined` (shop category branch):**
     1. If `isPublic` → throw `InvalidCategoryVisibilityError` (`400` `"A category associated with a shop cannot be public."`). **Unreachable via HTTP** because Zod's refine already rejected `shop_id` + `is_public: true` with `400 Validation error`.
     2. Calls `getShopsService.getOneShop(userId, shop_id)` (no explicit `getDeletedShops`, so `false`). This runs the full [shared `getOneShop` flow](./shops.md#shared-getoneshop-lookup-flow):
        - checks caller `user.read_self` (`403`), caller user row exists and is not soft-deleted (`404` `UserNotFoundError`), shop exists and is not soft-deleted (`404` `ShopNotFoundError` `"The requested shop was not found."`), and `shop.read_self` (if caller owns the shop) or `shop.read_one` (if non-owner).
     3. If `shop.owner_id !== userId` → `403` `ForbiddenError`. **Shop ownership is required even for `admin`/`superadmin`** (`category.create` does not bypass ownership). Non-owners can never create a category for someone else's shop.
   - **Else if `isPublic` is `true` (public platform category branch, `shop_id` omitted):**
     - Checks `getPermission(userId, "category.create")` → `false` throws `403` `ForbiddenError`. Under default seed data **all four roles hold `category.create`**, so this check passes for every seeded role — any authenticated user (including `customer`) can create a public platform category. (Only a custom/reconfigured role stripped of `category.create` would get `403` here.)
   - **Else (`shop_id` omitted and `is_public` is `false` or omitted — the Zod default):**
     - **No permission check at all.** Execution falls straight through to the database insert with `isPublic: false` and `shopId: null`, which **violates `categories_public_shop_check`**.
4. Opens a transaction (outside `try`), then inside `try` inserts via `Categories.create`:
   `{ id: randomUUID(), name, isPublic, shopId: payload.shop_id ?? null, createdBy: userId, createdAt: now, updatedAt: now }`.
   - On success (when owning the transaction) commits and returns `toCreateCategoryData`.
   - On error: rolls back its own transaction, rethrows `ApplicationError` unchanged, wraps any other error in **`500` `CategoryCreationError`** (`"Unable to create the category."`) with cause preserved.
   - Common `500 CategoryCreationError` causes:
     - `shop_id` omitted + `is_public: false` (or omitted) → CHECK constraint violation.
     - FK race: `shop_id` or caller `created_by` row hard-deleted between lookup and insert.

**Success response — `201`:**
```json
{
  "success": true,
  "message": "category created successfully",
  "data": {
    "id": "7b4c9e10-2a31-4f6e-9c0d-8e1f2a3b4c5d",
    "name": "Electronics",
    "is_public": true,
    "shop_id": null,
    "created_at": "2026-12-20T10:00:00.000Z",
    "updated_at": "2026-12-20T10:00:00.000Z"
  }
}
```
For a private shop category the only difference is `"is_public": false` and `"shop_id": "<shop UUID>"`.

**Errors:**

| Status | `message` | When |
|---|---|---|
| 400 | `"Validation error"` | Missing/empty/>255 `name`; non-boolean `is_public`; non-UUID `shop_id`; `shop_id` provided together with `is_public: true` (`detail` path `is_public`, message `"is_public must be false when shop_id is provided."`) |
| 401 | `"Unauthorized"` | Missing `zhantila_session` cookie (middleware) |
| 401 | `"Authentication is required."` | Falsy `userId` inside controller/service (`UnauthorizedError`, normally unreachable after `authenticate`) |
| 403 | `"You do not have permission to perform this action."` | Creating a public category without `category.create` (not reachable under default seed roles); creating `shop_id` category for a shop you do not own; caller missing `user.read_self` or `shop.read_self`/`shop.read_one` inside `getOneShop` |
| 404 | `"The requested shop was not found."` | `shop_id` refers to nonexistent or soft-deleted shop (from `getOneShop`) |
| 404 | `"No Zhantila account was found for this identity. Please register."` | Caller's own `users` row soft-deleted/missing inside `getOneShop` (`UserNotFoundError`) |
| 500 | `"Unable to create the category."` | `shop_id` omitted with `is_public` false/omitted (DB CHECK violation); non-`ApplicationError` insert failure inside transaction |
| 500 | `"Unable to retrieve shops."` | Non-`ApplicationError` DB failure inside `getOneShop` during `shop_id` branch lookup (`ShopReadError`) |
| 500 | `"The requested operation could not be completed"` | Cookie present but session missing/expired in Redis; transaction-begin failure before `try`; non-`ApplicationError` failure in `getPermission` before `try` |

---

### `GET /api/v1/categories/get`

Lists categories with pagination and optional `search`, `shop_id`, or `is_public` filters. **Behavior depends dramatically on which branch the query parameters select.**

**Authentication & middleware:** `optionalAuthenticate` → `validate({ query: getAllCategoriesSchema })` → controller.

**Query parameters (`getAllCategoriesSchema`):**

| Parameter | Type (query string) | Required | Default | Rules |
|---|---|---|---|---|
| `page` | integer string | **Yes** | — | Coerced integer `>= 1`. No default. |
| `limit` | integer string | **Yes** | — | Coerced integer `1..100`. No default. |
| `sort` | string | **Yes** | — | Enum **`["created_at"]` only** — no default; omitting `sort` is a `400`. |
| `order` | string | No | `"desc"` | `"asc"` or `"desc"`. |
| `is_public` | `"true"` \| `"false"` | No | **`false`** | Preprocessed boolean string. Defaults to **`false`** — critical for branch selection. |
| `shop_id` | string (UUID) | No | — | UUID string. |
| `search` | string | No | — | Trimmed `min(1)` `max(100)`. Matched case-insensitively against category `name` (`name ILIKE '%<search>%'`). |

- **Zod refine (same as create):** `shop_id` may not be combined with `is_public=true` → `400` `"Validation error"` with `detail: [{ "path": "is_public", "message": "is_public must be false when shop_id is provided." }]`. Passing `shop_id` **without** `is_public` is valid because `is_public` defaults to `false`.
- Pagination `meta` has `{ page, limit, total }`, where `total` is the unpaginated matching row count (`findAndCountAll` `count`) and `offset = (page - 1) * limit`.
- Ordering is `ORDER BY created_at ASC|DESC` (by Zod-validated `order`); there is **no tie-breaker secondary sort** when multiple categories share identical `created_at`.

**Branch selection (`GetCategoriesService.getAllCategories`) — evaluated in this order:**

#### Branch 1: `shop_id` is supplied (truthy)

- `is_public` is `false` (default or explicit; `true` was rejected by Zod).
- **Permissions: NONE.** Anonymous users are allowed. `category.read_all` is **not** checked.
- Calls `getShopsService.getShopsByIds([shop_id])` (no permission checks, includes soft-deleted shops at SQL level), then finds `candidate.id === shop_id && !candidate.deletedAt`:
  - Missing or **soft-deleted shop** → throws **`404` `ShopNotFoundError`** (`"The requested shop was not found."`).
  - Database error inside `getShopsByIds` → wrapped in **`500` `ShopReadError`** (`"Unable to retrieve shops."`).
- Queries repository with `{ isPublic: false, shopId: shop_id, deletedAt: null, ...search }`:
  - Returns **only private categories** belonging to that shop. Public categories cannot belong to a shop due to DB CHECK, so `shop_id` never returns public categories.
- **Privacy implication:** **Anyone on the internet (unauthenticated) can enumerate the private categories of any non-deleted shop** just by knowing its UUID. Shop UUIDs are public via `GET /api/v1/shops`.
- **`shop` field in response items is populated** (`{ id: shop.id, display_name: shop.displayName }`) — unlike the other two branches.
- Repository list query does **not** `include` `Shops`; the service attaches the shop summary it already fetched to every returned item.

#### Branch 2: `shop_id` omitted and `is_public === true` (explicitly `?is_public=true`)

- **Permissions: NONE.** Anonymous users are allowed. `category.read_all` is **not** checked.
- Queries repository with `{ isPublic: true, shopId: null, deletedAt: null, ...search }` (`shopId: null` generates SQL `shop_id IS NULL`).
- Returns all non-deleted public platform categories.
- **`shop` in every item is `null`** (list repository never joins `shops`).

#### Branch 3: fallback — `shop_id` omitted and `is_public` is `false` (default when `is_public` is omitted!)

**This is the default request shape: `GET /api/v1/categories/get?page=1&limit=10&sort=created_at` hits Branch 3.**

1. Calls `getPermissionService.getPermission(userId ?? "", "category.read_all")` with **no `try/catch`**:
   - **Anonymous caller (`userId` undefined → passed as `""`):** `PlatformUserRoles.findOne({ where: { userId: "" } })` executes `WHERE user_id = ''` against a PostgreSQL `UUID` column, which throws `SequelizeDatabaseError: invalid input syntax for type uuid: ""`. That is not an `ApplicationError` → returns **`500` generic `{"success": false, "message": "The requested operation could not be completed", "detail": null}`** — **not `401` and not `403`**.
   - **Authenticated caller without `category.read_all`** (`customer`, `moderator`): `getPermission` returns `false` → **`403` `ForbiddenError`** (`"You do not have permission to perform this action."`).
   - **Admin / superadmin (`category.read_all` held):** proceeds to query repository with **`{ isPublic: false, shopId: null }`**.
2. Because `categories_public_shop_check` forbids `is_public = false AND shop_id IS NULL`, Branch 3 for admin/superadmin **always returns an empty list**:
   `data: []` and `meta: { page, limit, total: 0 }`, even when the database is full of categories. Admins cannot use `GET /get` to list "all categories" or "private categories".

**Success response — `200`:**
```json
{
  "success": true,
  "message": "categories selected successfully",
  "data": [
    {
      "id": "9c1d2e3f-4a5b-6c7d-8e9f-0a1b2c3d4e5f",
      "name": "Handmade",
      "is_public": false,
      "shop": {
        "id": "1a2b3c4d-5e6f-4a5b-8c7d-9e0f1a2b3c4d",
        "display_name": "Bole Crafts"
      },
      "created_at": "2026-12-20T10:00:00.000Z",
      "updated_at": "2026-12-20T10:00:00.000Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 1
  }
}
```
(The example shows Branch 1's `shop` object. In Branches 2 and 3, `"shop": null` for every item.)

**Errors:**

| Status | `message` | When |
|---|---|---|
| 400 | `"Validation error"` | Missing `page`/`limit`/`sort`, `page < 1`, `limit < 1` or `> 100`, `sort` other than `created_at`, non-UUID `shop_id`, invalid `is_public`/`order` string, empty/>100 `search`, or `shop_id` combined with `is_public=true` |
| 401 / 500 (session) | Standard session middleware errors | Only when a `zhantila_session` cookie is present and invalid/missing in Redis (optional auth delegates to full `authenticate`); no-cookie anonymous requests never return `401` |
| 403 | `"You do not have permission to perform this action."` | Branch 3 by an authenticated `customer`/`moderator` (missing `category.read_all`) |
| 404 | `"The requested shop was not found."` | Branch 1 when `shop_id` is nonexistent or soft-deleted |
| 500 | `"Unable to retrieve shops."` | Branch 1 DB failure inside `getShopsByIds` (`ShopReadError`) |
| 500 | `"The requested operation could not be completed"` | Branch 3 **anonymous** call (Postgres `invalid input syntax for type uuid: ""` in `getPermission(userId ?? "", ...)`), or any unwrapped Postgres error in `getPermission` or `getAllCategories` repository query (service/repo list method have no `try/catch`) |

---

### `GET /api/v1/categories/get/{id}`

Fetches a single non-deleted category by ID.

**Authentication & middleware:** `validate({ params: getOneCategorySchema })` → controller.
**No `authenticate` and no `optionalAuthenticate`:** cookies are completely ignored — even a bogus/expired `zhantila_session` cookie cannot cause a `401`/`500` on this endpoint. It is always public.

**Path parameters:**
- `id` (`z.uuid()` required). Invalid UUID → `400` `"Validation error"` (`detail` path `id`).

**Execution (`GetCategoriesService.getOneCategory`):**
1. Controller takes `req.validated.params.id` (fallback `req.params.id`); falsy → `400` `ApplicationError("Invalid category id.", { code: "INVALID_CATEGORY_ID" })` (unreachable after `validate`).
2. Repository `getOneCategory` runs `Categories.findOne` with:
   - `where: { id: categoryId, deletedAt: null }`
   - `include`: `model: Shops, as: "shop", attributes: ["id", "displayName"], required: false` — **no `deletedAt` filter on the included shop**.
3. `null` → **`404` `CategoryNotFoundError`** (`"The requested category was not found."`).
4. Returns `toCategoryWithShop`:
   - `shop` is `{ id, display_name }` when the row's `shop_id` references an existing `shops` row — **including a soft-deleted shop** — and `null` for public platform categories.
5. **No visibility check and no permission check:**
   - `is_public` is not inspected at all.
   - Anyone (anonymous included) can fetch **any non-deleted private shop category by UUID**, including categories belonging to soft-deleted shops, and receive the shop's `id` and `display_name` (not `owner_id`, not shop status).
6. Error handling: `getOneCategory` in both service and repository has **no `try/catch`**. Database errors (other than a `null` result) escape unwrapped as generic **`500` `"The requested operation could not be completed"`** (there is no `CategoryReadError` class).

**Success response — `200`:**
```json
{
  "success": true,
  "message": "category selected successfully",
  "data": {
    "id": "9c1d2e3f-4a5b-6c7d-8e9f-0a1b2c3d4e5f",
    "name": "Handmade",
    "is_public": false,
    "shop": {
      "id": "1a2b3c4d-5e6f-4a5b-8c7d-9e0f1a2b3c4d",
      "display_name": "Bole Crafts"
    },
    "created_at": "2026-12-20T10:00:00.000Z",
    "updated_at": "2026-12-20T10:00:00.000Z"
  }
}
```

**Errors:**

| Status | `message` | When |
|---|---|---|
| 400 | `"Validation error"` | `id` is not a valid UUID |
| 404 | `"The requested category was not found."` | Category does not exist or has been soft-deleted |
| 500 | `"The requested operation could not be completed"` | Unwrapped database failure during `findOne` (no `try/catch` wrapping in service or repository) |

---

### `PATCH /api/v1/categories/update/{id}`

Updates `name` and/or `is_public` of a category. `shop_id` and `created_by` **can never be changed** through this endpoint (unknown keys are stripped).

**Authentication & middleware:** `authenticate` → `validate({ params: getOneCategorySchema, body: updateCategorySchema })` → controller.

**Path parameter:** `id` (`z.uuid()` required) → invalid UUID gives `400` `"Validation error"`.

**Request body (`updateCategorySchema`):**

| Field | Type | Required | Rules |
|---|---|---|---|
| `name` | string | No | Trimmed, `min(1)`, `max(255)`. |
| `is_public` | boolean | No | JSON boolean. Presence (even `false`) selects the `category.update` admin branch. |

- **No at-least-one-field refine:** `{}` is **valid per Zod**. It later fails with `404` `CategoryNotFoundError` because of how Sequelize `update({})` reports affected rows (see step 5 below).
- Sending only unknown fields (e.g. `{"shop_id": "..."}`) also strips to `{}` and follows the `{}` path.

**Controller pre-checks:**
- `userId = req.user?.userId ?? req.user?.id`; falsy → `401` `UnauthorizedError`.
- Fallback `400` `"Invalid category id."` (`INVALID_CATEGORY_ID`) and `400` `"Invalid request body."` (`INVALID_BODY`) guards (unreachable after `validate`).

**Top-level routing (`UpdateCategoriesService.updateCategory`):**
- `isPublicSupplied = payload.is_public !== undefined`.
- If `true` → `updateWithSuppliedVisibility`. If `false` → `updateWithOmittedVisibility`.
- The service itself does **not** re-check `userId` (controller did).

#### Path A — `is_public` supplied in body (`updateWithSuppliedVisibility`)

1. Checks `getPermission(userId, "category.update")` **before any lookup** and outside `try`:
   - Missing → **`403` `ForbiddenError`** (`customer`, `moderator`, and non-admin shop owners always fail here — **even when sending `is_public: false` on a category that is already private**).
   - Because this check runs before existence lookup, a `customer` sending `is_public` for a nonexistent `id` gets `403`, not `404`.
2. Opens transaction (outside `try`), then inside `try`:
3. Loads `existing` via `getCategoriesService.getOneCategory(categoryId, activeTransaction)`:
   - Missing or soft-deleted → `404` `CategoryNotFoundError` (rethrown unchanged as `ApplicationError`).
   - Unwrapped DB error in `getOneCategory` is non-`ApplicationError` **inside `try`** → caught here and wrapped into **`500` `CategoryUpdateError`** (`"Unable to update the category."`).
4. Checks `if (payload.is_public === true && existing.shop !== null) throw new ForbiddenError()`:
   - `existing.shop` is non-null whenever the category is shop-owned (`shop_id` non-null and shop row exists — FK `ON DELETE SET NULL` prevents dangling `shop_id`), including **soft-deleted shops**.
   - Therefore making a **shop-owned category public** returns **`403` `ForbiddenError`** (`"You do not have permission to perform this action."`), **not** `400` `InvalidCategoryVisibilityError`. `InvalidCategoryVisibilityError` is never thrown by update.
   - The shop association is never cleared (`shop_id` is never updated).
5. Calls `UpdateCategoriesRepository.updateCategory`:
   - Builds `changes` from only defined fields: `name` and `isPublic`. `shopId` is never touched.
   - Runs `Categories.update(changes, { where: { id: categoryId, deletedAt: null }, transaction, returning: true })`.
   - Returns `null` when `affectedCount === 0 || !updatedRows[0]`.
   - Service throws `CategoryNotFoundError` (`404`) when repository returns `null`.
6. Commits (if owning tx) and returns `toResponse` (`shop_id` from the record).
   - Any non-`ApplicationError` failure inside `try` rolls back and wraps into **`500` `CategoryUpdateError`**.

**Outcome matrix for Path A (admin/SA with `category.update`):**

| Existing category | Payload `is_public` | Result |
|---|---|---|
| Public (`is_public: true, shop_id: null`) | `true` | `200` OK (`is_public` stays `true`) |
| Public (`is_public: true, shop_id: null`) | `false` | **`500` `"Unable to update the category."`** — sets `isPublic = false` while `shop_id` stays `NULL`, violating `categories_public_shop_check`. **Converting a public category to private is broken.** |
| Private shop (`is_public: false, shop_id: X`) | `false` | `200` OK (`is_public` stays `false`; updates `name` if given). Works for admin/SA regardless of shop ownership. |
| Private shop (`is_public: false, shop_id: X`) | `true` | **`403` `"You do not have permission to perform this action."`** (blocked by `existing.shop !== null` check). |

#### Path B — `is_public` omitted in body (`updateWithOmittedVisibility`)

1. Calls `existing = await getCategoriesService.getOneCategory(categoryId, transaction)` **outside any `try` and outside a service-owned transaction** (`transaction` argument is `undefined` over HTTP):
   - Missing/soft-deleted → **`404` `CategoryNotFoundError`**.
   - DB failure here → **unwrapped generic `500` `"The requested operation could not be completed"`** (not `CategoryUpdateError`).
2. Branches on **`existing.is_public` (current DB value)** — still before any `try`:
   - **If `existing.is_public` is `true`:** checks `getPermission(userId, "category.update")` → `false` throws **`403` `ForbiddenError`**. (DB error in `getPermission` → generic `500`.)
   - **If `existing.is_public` is `false` (private shop category):**
     1. `shopId = existing.shop?.id`; if falsy → `403` `ForbiddenError` (cannot happen for a DB-valid private category).
     2. `shops = await getShopsService.getShopsByIds([shopId], transaction)` — DB failure here throws **`500` `ShopReadError`** (`"Unable to retrieve shops."`, not `CategoryUpdateError`).
     3. Finds `shop` where `s.id === shopId && !s.deletedAt`:
        - If not found (shop soft-deleted) → **`404` `ShopNotFoundError`** (`"The requested shop was not found."`) — **even admin/SA cannot rename a private category whose shop is soft-deleted**.
     4. If `shop.ownerId !== userId` → **`403` `ForbiddenError`** — **strict shop ownership: `admin` and `superadmin` cannot rename someone else's shop category via Path B**, and `category.update_self_shop` is **not** checked (owners need no category permission).
3. Opens its own transaction and runs the same repository `updateCategory` call with only `{ ...(payload.name !== undefined ? { name: payload.name } : {}) }` (`isPublic` omitted), inside `try`:
   - Repository returns `null` when `affectedCount === 0 || !updatedRows[0]` → service throws `CategoryNotFoundError` (`404`) (rethrown unchanged, rollback performed).
   - Other non-`ApplicationError` DB errors inside `try` → `500` `CategoryUpdateError`.

**The `{}` empty-body quirk (both paths, most visible on Path B):**
- Zod permits `{}`. Path B performs permission/ownership checks first (so a non-owner still gets `403` rather than `404`).
- Then `updateCategoriesRepository.updateCategory` builds `changes = {}` and calls `Categories.update({}, ...)`.
- Sequelize's `Model.update({}, ...)` short-circuits on the empty field set and resolves to `[0, []]` (`affectedCount = 0`) without updating any row. Because `affectedCount === 0`, the repository returns `null` even though the row exists and matches `where`.
- Result: **`{}` returns `404` `"The requested category was not found."`** on an existing category (after authorization checks pass). Sending `{"name": "<same existing name>"}` works and returns `200` (Postgres still updates a row to the same value).

**Success response — `200`:**
```json
{
  "success": true,
  "message": "category updated successfully",
  "data": {
    "id": "7b4c9e10-2a31-4f6e-9c0d-8e1f2a3b4c5d",
    "name": "Consumer Electronics",
    "is_public": true,
    "shop_id": null,
    "created_at": "2026-12-20T10:00:00.000Z",
    "updated_at": "2026-12-21T10:00:00.000Z"
  }
}
```
Note `shop_id` key (not `shop` object), no `created_by`.

**Errors:**

| Status | `message` | When |
|---|---|---|
| 400 | `"Validation error"` | Invalid UUID `id`; `name` empty/whitespace-only/>255; `is_public` not boolean |
| 401 | `"Unauthorized"` / `"Authentication is required."` | Missing session cookie (`"Unauthorized"`) / falsy `userId` in controller (`"Authentication is required."`) |
| 403 | `"You do not have permission to perform this action."` | Path A: caller lacks `category.update` (even shop owner). Path A: `is_public: true` on shop-owned category (also admin/SA). Path B public: caller lacks `category.update`. Path B private: caller is not shop owner (even admin/SA) or `shop_id` missing on `shop`. |
| 404 | `"The requested category was not found."` | Category missing/soft-deleted (`getOneCategory` runs after permission in Path A, and **before** permission in Path B — see note below); `{}` payload on an existing category after authorization checks pass |
| 404 | `"The requested shop was not found."` | Path B private shop category whose shop is soft-deleted (or shop lookup found no non-deleted shop) |
| 500 | `"Unable to update the category."` | Path A: `is_public: false` on public platform category (CHECK violation); non-`ApplicationError` DB failure inside `updateWithSuppliedVisibility`'s `try` (including `getOneCategory` DB errors in Path A); non-`ApplicationError` failure inside `try` during `update` in either path |
| 500 | `"Unable to retrieve shops."` | Path B private: `getShopsByIds` DB failure (`ShopReadError`) |
| 500 | `"The requested operation could not be completed"` | Path B: unwrapped DB failure in initial `getOneCategory` or `getPermission` before `try`; transaction-begin failure before `try` |

> **Order-of-checks note for `404` vs `403` on nonexistent IDs:**
> - **Path A (`is_public` in body):** `category.update` permission is checked **first** → non-admin gets `403` even for a nonexistent ID; admin gets `404` (inside `try`).
> - **Path B (`is_public` omitted):** `getOneCategory` lookup runs **first** → anyone (once authenticated) gets `404` for a missing/soft-deleted ID. Only if the category exists do permission/ownership checks run (`403` for non-authorized callers).

---

### `DELETE /api/v1/categories/delete/{id}`

Soft-deletes a category (`deleted_at = now()`). Does not touch listings (`listings.category_id` points to a soft-deleted category row, which is still valid at the SQL FK level — listings are not unlinked on soft delete).

**Authentication & middleware:** `authenticate` → `validate({ params: getOneCategorySchema })` → controller.

**Path parameter:** `id` (`z.uuid()` required) → invalid UUID gives `400` `"Validation error"`.

**Exact check sequence (`DeleteCategoriesService.deleteCategory`):**
1. Controller/service `userId` falsy → `401` `UnauthorizedError`.
2. Calls `getCategoriesService.getOneCategory(categoryId, transaction)` **before `try` and outside an owned transaction** (`transaction` is `undefined` over HTTP):
   - Missing or soft-deleted → **`404` `CategoryNotFoundError`** (`"The requested category was not found."`).
   - DB failure here → **unwrapped generic `500`** `"The requested operation could not be completed"` (not `CategoryDeletionError`).
3. Branches on **`category.is_public || !category.shop`** (all lookups below still **outside `try`**):
   - **Branch A — `category.is_public` is `true` (or `shop` association is somehow absent):**
     - Checks `getPermission(userId, "category.delete")` → `false` throws **`403` `ForbiddenError`** (`admin` and `superadmin` pass; `customer`/`moderator` fail). DB error in `getPermission` → generic `500`.
     - Shop ownership is **not** checked (public categories have `shop_id NULL` anyway).
   - **Branch B — private shop category (`category.is_public === false` and `category.shop` non-null):**
     - Calls `getShopsService.getShopsByIds([category.shop.id], transaction)` (DB failure → **`500` `ShopReadError`** `"Unable to retrieve shops."`).
     - Finds `candidate.id === category.shop?.id && !candidate.deletedAt`:
       - If no non-deleted shop found → **`404` `ShopNotFoundError`** (`"The requested shop was not found."`). Because `category.shop` comes from an include **without** a shop `deletedAt` filter, a category belonging to a **soft-deleted shop** reaches Branch B and fails with `404` `ShopNotFoundError` — **its owner and even `superadmin` cannot delete it via this endpoint**.
     - If `shop.ownerId !== userId` → **`403` `ForbiddenError`** — **strict ownership: `admin`/`superadmin` with `category.delete` cannot delete another user's private shop category** (they fail the `category.is_public` branch gate and fall into Branch B, which ignores `category.delete`).
4. Opens transaction and inside `try` calls `DeleteCategoriesRepository.deleteCategory(categoryId, tx)`:
   - Executes `Categories.update({ deletedAt: new Date() }, { where: { id: categoryId, deletedAt: null }, transaction })` and returns `affectedCount > 0`.
   - Service commits its transaction on success and **returns the boolean** `deleted` (`true` in normal flow; `false` only if a concurrent transaction soft-deleted the row between step 2 and step 4).
   - Non-`ApplicationError` error inside `try` → rollback and wrap in **`500` `CategoryDeletionError`** (`"Unable to delete the category."`).
5. **Controller ignores the returned boolean** and always sends:
   ```json
   {
     "success": true,
     "message": "category removed successfully"
   }
   ```
   (`200` with `success` and `message` only — **no `data` field**, even on the race where repository returned `false`.)

**Errors:**

| Status | `message` | When |
|---|---|---|
| 400 | `"Validation error"` | `id` is not a valid UUID |
| 401 | `"Unauthorized"` / `"Authentication is required."` | Missing session cookie (`"Unauthorized"`) / falsy `userId` (`"Authentication is required."`) |
| 403 | `"You do not have permission to perform this action."` | Branch A without `category.delete`; Branch B when caller does not own the shop (applies to admin/SA too on others' shops) |
| 404 | `"The requested category was not found."` | Category missing or already soft-deleted (checked before permissions — so anyone authenticated gets `404` on nonexistent IDs here, unlike update Path A) |
| 404 | `"The requested shop was not found."` | Branch B category belongs to a soft-deleted shop |
| 500 | `"Unable to delete the category."` | Non-`ApplicationError` DB failure during `Categories.update` inside `try` |
| 500 | `"Unable to retrieve shops."` | Branch B `getShopsByIds` DB failure |
| 500 | `"The requested operation could not be completed"` | Unwrapped DB failure during initial `getOneCategory` or `getPermission` before `try`, or transaction-begin failure |

## Domain error reference

All category error classes extend `ApplicationError`. Their `code` property is **server-internal only** — the HTTP error handler serializes only `statusCode`, `message`, and `detail` (`detail` defaults to `null`).

| Error class | HTTP status | Internal code (`code`) | Default `message` | Thrown when |
|---|---|---|---|---|
| `CategoryCreationError` | 500 | `CATEGORY_CREATION_FAILED` | `"Unable to create the category."` | Non-`ApplicationError` failure inside `createCategory` transaction `try` (incl. DB CHECK `categories_public_shop_check` violation on `shop_id` omitted + `is_public` false/omitted) |
| `InvalidCategoryVisibilityError` | 400 | `INVALID_CATEGORY_VISIBILITY` | `"A category associated with a shop cannot be public."` | Service guard `shop_id !== undefined && isPublic` in create — **unreachable via HTTP** because Zod refine returns `400 Validation error` first; never thrown in update |
| `CategoryNotFoundError` | 404 | `CATEGORY_NOT_FOUND` | `"The requested category was not found."` | Missing/soft-deleted category in getOne/update/delete; repository returning `null` on update (including `{}` body) |
| `CategoryUpdateError` | 500 | `CATEGORY_UPDATE_FAILED` | `"Unable to update the category."` | Non-`ApplicationError` failure inside update transaction `try` (incl. `is_public: false` CHECK violation on public category, or DB error inside Path A's `getOneCategory`) |
| `CategoryDeletionError` | 500 | `CATEGORY_DELETION_FAILED` | `"Unable to delete the category."` | Non-`ApplicationError` failure inside delete transaction `try` |

Reused errors from other domains (`src/domains/users/errors/user.errors.ts`, `src/domains/shops/errors/shop.errors.ts`):

| Error class | HTTP status | Internal code | Default `message` | Context |
|---|---|---|---|---|
| `ForbiddenError` | 403 | `FORBIDDEN` | `"You do not have permission to perform this action."` | Failed permission or ownership checks (including `is_public: true` on shop-owned category in update) |
| `UnauthorizedError` | 401 | `UNAUTHORIZED` | `"Authentication is required."` | Missing `userId` |
| `ShopNotFoundError` | 404 | `SHOP_NOT_FOUND` | `"The requested shop was not found."` | `shop_id` shop missing/soft-deleted on create (`getOneShop`), list Branch 1, update Path B, delete Branch B |
| `ShopReadError` | 500 | `SHOP_READ_FAILED` | `"Unable to retrieve shops."` | DB error in `getShopsByIds` (`GET /get` Branch 1, update Path B, delete Branch B) |
| `UserNotFoundError` | 404 | `USER_NOT_FOUND` | `"No Zhantila account was found for this identity. Please register."` | Caller's user row missing/soft-deleted in `getOneUser` during `POST /create` with `shop_id` |

There is **no `CategoryReadError`** — `GetCategoriesService` and `GetCategoriesRepository` never wrap read errors.

## OpenAPI vs implementation discrepancies

Because Categories is absent from OpenAPI, **every difference below is between runtime behavior and what an integrator would reasonably expect from the OpenAPI-documented conventions of the rest of the API** (or from standard REST/OpenAPI design):

1. **Entire domain missing from `docs/openapi3.x.json` and Swagger UI:**
   - `docs/openapi3.x.json` has 20 paths / 32 operations and zero `/api/v1/categories*` entries. `src/Infrastructure/openapi/Register.ts` aggregates users, shops, shop-follows, locations, location-requests, and app-level utility paths only.
   - `AGENTS.md` likewise describes 20 paths / 32 operations and never mentions the categories domain, its routes, its tables' domain service, or its permissions. Runtime actually serves **25 paths / 37 operations** (35 domain operations across 23 domain paths + 2 utility paths) — the entire 5-operation gap is Categories.
   - Running `npm run openapi:generate` would **not** fix this: generation only aggregates files already imported by `OpenAPIRegistry`, and no categories OpenAPI registration module is imported there.

2. **Non-REST verb-based paths and lowercase success messages:**
   - URLs are `/create`, `/get`, `/get/:id`, `/update/:id`, `/delete/:id` rather than REST `POST /`, `GET /`, `GET /:id`, `PATCH /:id`, `DELETE /:id` used by shops, locations, and users.
   - Success messages (`"category created successfully"`, `"category selected successfully"`, `"categories selected successfully"`, `"category updated successfully"`, `"category removed successfully"`) are all lowercase with no trailing period. By contrast, the 29 OpenAPI-documented domain `2xx` responses pin literal `message` strings (`"Shop created successfully."`, `"Location created successfully."`, etc.) that match their controllers' capitalized, period-terminated messages. Nothing in OpenAPI's conventions prepares a client generated from it for these URLs, paths, or message strings.

3. **Three different response object shapes and inconsistent pagination / delete envelopes:**
   - Create and update return `shop_id` (`string | null`); single-get and list return `shop` (`{ id, display_name } | null`) and omit `shop_id` entirely; delete omits `data` altogether (and ignores the repository boolean).
   - List returns `meta` at the **top level** (`{ success, message, data, meta }`), whereas OpenAPI's paginated endpoints (`GET /users`, `GET /location-requests`, `GET /shops/follows/followers`, `GET /shops/follows/following`, `GET /locations`) all nest `meta` inside `data` alongside `data: { data: [...], meta }`, and `GET /shops` returns a bare array.
   - `CategoryWithShop.shop` is `null` for every item on `GET /get` unless `shop_id` was the query filter — and in that branch it is populated only after an extra shop check. On `GET /get/{id}` `shop` can be non-null even for a **soft-deleted shop**, and `shop` is populated whenever `shop_id` is non-null regardless of shop soft deletion.

4. **Anonymous `GET /api/v1/categories/get` default call returns `500`, not data or `401`/`403`:**
   - `page`, `limit`, and `sort` are all required with no defaults, and `is_public` defaults to `false`.
   - An unauthenticated client calling the obvious URL `GET /api/v1/categories/get?page=1&limit=10&sort=created_at` lands in Branch 3, which calls `getPermission("", "category.read_all")`, causing PostgreSQL `invalid input syntax for type uuid: ""` and an unhandled **`500` `"The requested operation could not be completed"`**.
   - An authenticated `customer`/`moderator` making that exact same request gets **`403`** instead, and an `admin`/`superadmin` gets **`200` with `data: []` and `total: 0` forever** (querying `isPublic: false, shopId: null`, an impossible row shape under the DB CHECK constraint).
   - The same endpoint works anonymously (returning real data) only with `?is_public=true` or `?shop_id=<uuid>`.

5. **Private categories are publicly readable — including private categories of soft-deleted shops on single-get:**
   - `GET /api/v1/categories/get/{id}` has **no auth middleware at all** and performs no `is_public` or permission check. Any anonymous caller with a category UUID can read a private shop category (`is_public: false`).
   - `GET /api/v1/categories/get?shop_id=<shopUuid>` also has **no permission check** and returns **private** categories (`is_public = false`) to anonymous callers for any non-deleted shop. Since shop IDs are publicly enumerable from `GET /api/v1/shops` (public), shop private category names are effectively public by shop.
   - Single-get embeds `shop: { id, display_name }` even when the shop is soft-deleted; list-by-`shop_id` rejects soft-deleted shops with `404`. The **five seeded read-scoping category permissions** — `category.read_one`, `category.read_one_public`, `category.read_all_public`, `category.read_one_self_shop`, and `category.read_all_self_shop` — are never enforced anywhere in code.

6. **Authorization is inconsistent with the seeded `category.*` permission model:**
   - **`category.create` is granted to every role (including `customer`).** Any authenticated user can create a public platform category via `POST /create` with `{"name": "...", "is_public": true}`. Yet that same user **cannot rename it or delete it** (`category.update` and `category.delete` are admin/superadmin only, and public categories branch into permission checks rather than creator-ownership checks), and `category.make_public` is never checked even for admin workflows. The creator's UUID is stored in `created_by` (which the API never exposes) and is never used for authorization.
   - Half of the seeded category permissions (8 of 12) are dead code. In particular `category.update_self_shop` and `category.delete_self_shop` are never checked, and shop owners update/delete shop categories using **only** `shop.ownerId === userId` with no category permission.
   - Conversely, admins/superadmins (`category.update` and `category.delete` granted) **cannot** update or delete other users' private shop categories when `is_public` is omitted: those branches enforce strict shop ownership and ignore `category.update`/`category.delete`. Admins also cannot create a `shop_id` category for a shop they do not own (`POST /create` checks ownership, never `category.create`).
   - Sending `is_public: true` on a shop-owned category in `PATCH` throws **`403` `ForbiddenError`** rather than the dedicated `400` `InvalidCategoryVisibilityError` (`"A category associated with a shop cannot be public."`) that exists in the domain's error catalog (and is only referenced on create where Zod makes it unreachable).

7. **Multiple client-input mistakes produce `500` or misleading `404`/`403` instead of `400`/`409`:**
   - `POST /create` with no `shop_id` and omitted/`false` `is_public` is **valid per Zod and schema defaults**, has no permission check, and fails at insert with `categories_public_shop_check` violation → **`500` `"Unable to create the category."`**. Simply omitting optional `is_public` on a minimal `{ "name": "..." }` body triggers this `500` for **every** role, including `superadmin`.
   - `PATCH /update/:id` with `{"is_public": false}` on an existing public platform category passes all checks (admin/SA) and fails the same DB CHECK → **`500` `"Unable to update the category."`** (public → private transition is impossible via API).
   - `PATCH /update/:id` with `{}` (explicitly allowed — no at-least-one-field refine) returns **`404` `"The requested category was not found."`** for an existing category because Sequelize `update({}, ...)` reports `affectedCount = 0`.
   - Categories `name` is not unique anywhere in the schema or migrations, so duplicate names always return `201`/`200` (never `409` — here absence of `409` matches DB design, unlike `locations` and `shop_follows`).
   - Status-code ordering differs by endpoint: `PATCH` with `is_public` checks permission before existence (`403` for non-admin on missing ID); `PATCH` without `is_public` and `DELETE` check existence first (`404` for anyone on missing ID).

8. **Soft-deleted shop handling blocks owner/admin cleanup without surfacing the real cause:**
   - When a shop is soft-deleted (`shops.deleted_at` set), its private categories remain `is_public = false` with `shop_id` still pointing to that shop (soft delete never touches `categories`).
   - After shop soft deletion:
     - `GET /get/{id}` still returns the category with its `shop` summary, while `POST /create` for that `shop_id` returns `404 ShopNotFoundError`.
     - `GET /get?shop_id=...` returns `404 ShopNotFoundError` (cannot list the shop's remaining private categories).
     - `PATCH /update/:id` (omitting `is_public`) and `DELETE /delete/:id` both hit `ShopNotFoundError` **`404` `"The requested shop was not found."`** in their shop-ownership branches — so the shop owner (and even `superadmin`) **cannot rename or soft-delete these orphaned private categories through the API**, while public categories and `is_public: true` updates remain manageable. The error message points to the shop rather than explaining that the category is orphaned by a deleted shop.
