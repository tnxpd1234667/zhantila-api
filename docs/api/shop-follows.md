# Shop Follows API

Covers follow/unfollow and follow-list routes in `src/domains/shops/shop-follows/`, mounted at **`/api/v1/shops/follows`** in `src/App.ts`. OpenAPI tag: **`Shop follows`**.

- Related docs: [README (index, conventions, RBAC)](./README.md) · [Shops](./shops.md) · [Users](./users.md)

## Contents

- [Domain overview & data model](#domain-overview--data-model)
- [`POST /api/v1/shops/follows`](#post-apiv1shopsfollows)
- [`GET /api/v1/shops/follows/followers`](#get-apiv1shopsfollowsfollowers)
- [`GET /api/v1/shops/follows/following`](#get-apiv1shopsfollowsfollowing)
- [`GET /api/v1/shops/follows/is-following`](#get-apiv1shopsfollowsis-following)
- [`DELETE /api/v1/shops/follows/{shop_id}`](#delete-apiv1shopsfollowsshop_id)
- [Domain error reference](#domain-error-reference)
- [OpenAPI vs implementation discrepancies](#openapi-vs-implementation-discrepancies)

---

## Domain overview & data model

- **Table `shop_follows`:** columns `id` (UUID PK), `user_id` (follower), `shop_id` (followed shop), `followed_at` (`createdAt` / timestamp column — stored and returned as ISO string). No `updated_at`/`deleted_at`; follows are **hard-deleted**.
- **Foreign keys:** both `user_id → users.id` and `shop_id → shops.id` have **`ON DELETE CASCADE`** (`ON UPDATE CASCADE`). Hard-deleting a user or shop row in SQL would remove its follow rows automatically (HTTP user/shop deletes are soft-deletes and do not trigger this).
- **Uniqueness:** unique constraint on `(user_id, shop_id)` — a user can follow a given shop at most once.
- **No dedicated permissions exist for follows.** Authorization reuses shop permissions and ownership checks:
  - Follow (`POST`): **no permission check at all** beyond being authenticated with a valid Redis session (any role, including `customer`, can follow).
  - Unfollow (`DELETE`): checks follow existence (non-follow → `403`), then permission **`shop.delete_self`** (all seeded roles).
  - List followers (`GET /followers`): shop `getOneShop` flow + shop ownership + **`shop.read_self`**.
  - List following (`GET /following`) and `GET /is-following`: **no permission checks** beyond `authenticate` (caller sees only their own follows).
- **Soft-deleted records in lists:** `GetUsersService.getPublicProfilesByIds` and `GetShopsService.getShopsByIds` do **not** filter `deleted_at` (`deletedAt`). Therefore:
  - Soft-deleted users still appear in `GET /followers`.
  - Soft-deleted shops still appear in `GET /following`.
  - Both service methods are wrapped in `try/catch` mapping DB failures to `500` `UserReadError` (`"Unable to retrieve users."`) and `ShopReadError` (`"Unable to retrieve shops."`) respectively.

### Common authentication behavior

All 5 follow routes pass through `authenticate` (attached on each route inside the follow routers, and `POST` is additionally behind `authenticate` at `App.ts` mount):

- No `zhantila_session` cookie → `401` `{ "success": false, "message": "Unauthorized", "detail": "Authentication is required." }`.
- Cookie present but Redis session expired/missing → `500` `{ "success": false, "message": "The requested operation could not be completed", "detail": null }`.
- Authenticated requests then run `validate(...)` before the controller (`400` `"Validation error"` on Zod failure).

---

### `POST /api/v1/shops/follows`

Follows a shop as the authenticated user.

- **Authentication:** required (`authenticate`).
- **Middleware order:** `authenticate` → `validate({ body: followShopSchema })` → controller.
- **Permissions:** **none** (no `GetPermissionService` call in `FollowShopsService`).

**Request body** (`followShopSchema`):

| Field | Type | Required | Constraints |
|---|---|---|---|
| `shop_id` | string (UUID) | Yes | `z.uuid()`. Must be sent in JSON body (not query or path). Unknown body keys stripped. |

**Execution flow:**

1. Controller checks `req.user?.userId ?? req.user?.id` → `401` `UnauthorizedError` if falsy (unreachable after `authenticate`).
2. Opens Postgres transaction and inserts `{ user_id: userId, shop_id: shopId }` via `FollowShopsRepository.followShop` (generates UUID and `followedAt` timestamp).
3. **No shop existence check and no `deleted_at` check on the shop:**
   - If `shop_id` does **not** exist in `shops`, PostgreSQL raises a foreign-key violation (`ForeignKeyConstraintError`, a non-`UniqueConstraintError`) → caught and wrapped in **`500` `ShopFollowCreationError`** (`"Unable to follow the shop."`). **Not `404`.**
   - If the shop is **soft-deleted**, insert **succeeds** (`201`).
4. Error handling order in `catch` (after rollback):
   - `error instanceof ApplicationError` → rethrown unchanged.
   - `error instanceof UniqueConstraintError` (violating `(user_id, shop_id)` unique constraint) → **`409` `ShopAlreadyFollowedError`** (`"You already follow this shop."`).
   - Any other error (FK violation, connection failure, etc.) → **`500` `ShopFollowCreationError`**.

**Success (`201`):** `message: "Shop followed successfully."` (`followed_at` is ISO timestamp string).

```json
{
  "success": true,
  "message": "Shop followed successfully.",
  "data": {
    "id": "2a4b6c8d-1234-4abc-8def-111111111111",
    "user_id": "7d9e2c10-1234-4abc-8def-0123456789ab",
    "shop_id": "b3f1c2d4-1111-4abc-9def-000000000001",
    "followed_at": "2026-12-24T09:00:00.000Z"
  }
}
```

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Missing `shop_id` in body or non-UUID value |
| 401 | `"Unauthorized"` | Missing session cookie |
| 409 | `"You already follow this shop."` | Caller already follows this shop |
| 500 | `"Unable to follow the shop."` | Nonexistent `shop_id` (FK violation), other DB insert error, or DB failure in transaction begin/commit |
| 500 | `"The requested operation could not be completed"` | Expired Redis session cookie |

---

### `GET /api/v1/shops/follows/followers`

Lists users who follow a specific shop. **Only the shop owner can call this endpoint.**

- **Authentication:** required (`authenticate`).
- **Middleware order:** `authenticate` → `validate({ query: getShopFollowersSchema })` → controller. **Query param name is `shop_id`, not `id`.**

**Query parameters** (`getShopFollowersSchema`):

| Parameter | Type | Required | Default | Constraints |
|---|---|---|---|---|
| `shop_id` | string (UUID) | **Yes** | — | `z.uuid()`. Shop whose followers are listed. |
| `limit` | integer (string coerced) | **Yes** | — | `1` to `100`. Offset = `(page - 1) * limit`. |
| `page` | integer (string coerced) | **Yes** | — | `>= 1`. |
| `order` | `"asc"` \| `"desc"` | No | `"desc"` | Sort on follow timestamp (`followedAt`). |

**Authorization & execution sequence (`GetShopFollowingsService.getShopFollowers`):**

1. Calls `getShopsService.getOneShop(userId, shop_id, false, transaction)` ([shared `getOneShop` flow](./shops.md#shared-getoneshop-lookup-flow)):
   - Caller needs `user.read_self` and non-deleted `users` row (`403` / `404 UserNotFoundError`).
   - Shop must exist and **not be soft-deleted** (`404` `ShopNotFoundError` `"The requested shop was not found."` otherwise — you cannot list followers of a soft-deleted shop even as its owner).
   - Caller needs `shop.read_self` (owner) or `shop.read_one` (non-owner). Non-owners normally pass this because all roles have `shop.read_one`.
2. **Ownership check:** `if (shop.owner_id !== userId) throw new ForbiddenError()` → **`403`** for any non-owner (including `admin` and `superadmin`).
3. **Permission check:** `getPermission(userId, "shop.read_self")` → **`403`** if false. (Redundant with step 1 for owners, but explicit.)
4. Paginates `shop_follows` with `findAndCountAll` (`order: followedAt` per `order`, `limit`, `offset`), then fetches user profiles for that page's `user_id`s via `getUsersService.getPublicProfilesByIds`.
5. Maps items with `.filter(follow => profilesById.has(follow.user_id))`:
   - Since `getPublicProfilesByIds` does **not** filter `deleted_at`, **soft-deleted follower users are included** with their stored `display_name`.
   - If a profile lookup ever omits an ID, that row is silently dropped from `data` while `meta.total` still reflects `findAndCountAll`'s `count`.

**Success (`200`):** `message: "Shop followers retrieved successfully."`, `meta` inside `data`.

```json
{
  "success": true,
  "message": "Shop followers retrieved successfully.",
  "data": {
    "data": [
      {
        "id": "2a4b6c8d-1234-4abc-8def-111111111111",
        "user": {
          "id": "7d9e2c10-1234-4abc-8def-0123456789ab",
          "display_name": "Selam Tesfaye"
        },
        "followed_at": "2026-12-24T09:00:00.000Z"
      }
    ],
    "meta": { "page": 1, "limit": 10, "total": 1 }
  }
}
```

Note: `user` contains only `id` and `display_name` (no email or avatar).

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Missing `shop_id`/`page`/`limit`, non-UUID `shop_id`, `limit > 100` |
| 401 | `"Unauthorized"` | Missing session cookie |
| 403 | `"You do not have permission to perform this action."` | Caller is not the shop owner, or lacks `user.read_self`/`shop.read_self`/`shop.read_one` |
| 404 | `"The requested shop was not found."` | Shop UUID nonexistent or shop soft-deleted |
| 404 | `"No Zhantila account was found for this identity. Please register."` | Caller's user row missing or soft-deleted |
| 500 | `"Unable to retrieve shop follows."` | DB error querying `shop_follows` (`ShopFollowReadError`) |
| 500 | `"Unable to retrieve users."` | DB error in `getPublicProfilesByIds` (`UserReadError`) |
| 500 | `"Unable to retrieve shops."` / `"The requested operation could not be completed"` | Shop lookup DB failure / expired Redis session |

---

### `GET /api/v1/shops/follows/following`

Lists shops followed by the authenticated user. Any authenticated user can call it for themselves (no target user parameter exists).

- **Authentication:** required (`authenticate`).
- **Middleware order:** `authenticate` → `validate({ query: getUserFollowingSchema })` → controller.
- **Permissions:** **none** beyond session authentication.

**Query parameters** (`getUserFollowingSchema`):

| Parameter | Type | Required | Default | Constraints |
|---|---|---|---|---|
| `limit` | integer (string coerced) | **Yes** | — | `1` to `100`. |
| `page` | integer (string coerced) | **Yes** | — | `>= 1`. |
| `order` | `"asc"` \| `"desc"` | No | `"desc"` | Sort on `followed_at`. |

**Execution flow (`getUserFollowing`):**

1. Repository `getUserFollowing({ ...payload, userId })` runs `findAndCountAll` on `shop_follows` for `user_id = userId`, ordered by `followed_at`, with `limit`/`offset` (`meta = { page, limit, total: count }`). DB errors here → **`500` `ShopFollowReadError`**.
2. Looks up shop rows for that page via `getShopsService.getShopsByIds(shopIds, transaction)` (`Shops.findAll` by `id IN (...)`, **no `deletedAt` filter**) → DB errors wrapped in **`500` `ShopReadError`**.
3. Filters items by `shopsById.has(follow.shop_id)` and maps `shop.displayName` (model attribute) to `display_name`. Soft-deleted shops appear normally.

**Success (`200`):** `message: "Followed shops retrieved successfully."`, `meta` inside `data`.

```json
{
  "success": true,
  "message": "Followed shops retrieved successfully.",
  "data": {
    "data": [
      {
        "id": "2a4b6c8d-1234-4abc-8def-111111111111",
        "shop": {
          "id": "b3f1c2d4-1111-4abc-9def-000000000001",
          "display_name": "Lucy Coffee House"
        },
        "followed_at": "2026-12-24T09:00:00.000Z"
      }
    ],
    "meta": { "page": 1, "limit": 10, "total": 1 }
  }
}
```

Note: `shop` contains only `id` and `display_name` (no `status`, `is_closed`, or `description`).

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Missing `limit`/`page`, `limit > 100`, invalid `order` |
| 401 | `"Unauthorized"` | Missing session cookie |
| 500 | `"Unable to retrieve shop follows."` | DB error querying `shop_follows` |
| 500 | `"Unable to retrieve shops."` | DB error in `getShopsByIds` |
| 500 | `"The requested operation could not be completed"` | Expired Redis session cookie |

---

### `GET /api/v1/shops/follows/is-following`

Checks whether the authenticated user currently follows a given shop. Returns a **bare boolean** in `data`.

- **Authentication:** required (`authenticate`).
- **Middleware order:** `authenticate` → `validate({ query: isFollowingShopSchema })` → controller.
- **Permissions:** **none**.

**Query parameters** (`isFollowingShopSchema`):

| Parameter | Type | Required | Constraints |
|---|---|---|---|
| `shop_id` | string (UUID) | **Yes** | `z.uuid()`. |

**Behavior:** `isUserFollowing` runs a single-row lookup on `shop_follows` for `(userId, shop_id)` (`ShopFollows.findOne`) and returns `!!follow` — `true` if a row exists, `false` otherwise. **No shop lookup is performed:** for a nonexistent or soft-deleted `shop_id`, returns `200` with `data: false` (or `true` if a follow row still exists on a soft-deleted shop). DB errors wrap in `500` `ShopFollowReadError`.

**Success (`200`):** `message: "Follow status retrieved successfully."`

```json
{
  "success": true,
  "message": "Follow status retrieved successfully.",
  "data": true
}
```

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Missing `shop_id` or non-UUID value |
| 401 | `"Unauthorized"` | Missing session cookie |
| 500 | `"Unable to retrieve shop follows."` | DB query failure |
| 500 | `"The requested operation could not be completed"` | Expired Redis session cookie |

---

### `DELETE /api/v1/shops/follows/{shop_id}`

Unfollows a shop for the authenticated user. Hard-deletes the `shop_follows` row. Returns a **bare boolean** in `data`.

- **Authentication:** required (`authenticate`).
- **Middleware order:** `authenticate` → `validate({ params: deleteShopFollowSchema })` → controller.
- **Path parameters:** `shop_id` (string UUID, required, `z.uuid()` — **snake_case `shop_id`**, not `id`).

**Exact check sequence (`DeleteShopFollowsService.removeShopFollow`):**

1. `userId` falsy → `401 UnauthorizedError`.
2. **`isUserFollowing(userId, shopId)`** (no transaction passed to this pre-check):
   - DB error → **`500` `ShopFollowReadError`** (`"Unable to retrieve shop follows."`).
   - Returns `false` (caller does not follow this shop — **including nonexistent `shop_id`**) → throws **`403 ForbiddenError`** (`"You do not have permission to perform this action."`).
   - **Not `404`, and not `200` with `data: false`** for a non-followed shop.
3. `if (isSelf)` checks permission **`shop.delete_self`** (reused shop permission, all seeded roles) → `403` if missing.
4. Opens Postgres transaction and hard-deletes the `shop_follows` row for `(userId, shopId)`. Returns `affectedCount > 0`. Non-`ApplicationError` failure → **`500` `ShopFollowDeletionError`** (`"Unable to remove the shop follow."`).

**Success (`200`):** `message: "Shop unfollowed successfully."`

```json
{
  "success": true,
  "message": "Shop unfollowed successfully.",
  "data": true
}
```

**Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Non-UUID `shop_id` path parameter |
| 401 | `"Unauthorized"` | Missing session cookie |
| 403 | `"You do not have permission to perform this action."` | Caller does not currently follow the shop (or lacks `shop.delete_self`) |
| 500 | `"Unable to retrieve shop follows."` | DB failure during pre-check |
| 500 | `"Unable to remove the shop follow."` | DB failure during hard delete |
| 500 | `"The requested operation could not be completed"` | Expired Redis session cookie |

---

## Domain error reference

From `src/domains/shops/shop-follows/errors/shopFollow.errors.ts` (`code` is server-only):

| Class | Status | Server `code` | Default `message` |
|---|---:|---|---|
| `ShopFollowCreationError` | 500 | `SHOP_FOLLOW_CREATION_FAILED` | `"Unable to follow the shop."` |
| `ShopAlreadyFollowedError` | 409 | `SHOP_ALREADY_FOLLOWED` | `"You already follow this shop."` |
| `ShopFollowReadError` | 500 | `SHOP_FOLLOW_READ_FAILED` | `"Unable to retrieve shop follows."` |
| `ShopFollowDeletionError` | 500 | `SHOP_FOLLOW_DELETION_FAILED` | `"Unable to remove the shop follow."` |

Also reachable from collaborating services:

| Class | Status | `message` | Context |
|---|---:|---|---|
| `ShopNotFoundError` | 404 | `"The requested shop was not found."` | `GET /followers` when shop missing or soft-deleted |
| `ShopReadError` | 500 | `"Unable to retrieve shops."` | Shop DB lookups (`GET /followers` lookup or `GET /following` batch lookup) |
| `UserReadError` | 500 | `"Unable to retrieve users."` | DB failure in `getPublicProfilesByIds` during `GET /followers` |
| `UserNotFoundError` | 404 | `"No Zhantila account was found for this identity. Please register."` | `GET /followers` when caller's own `users` row is missing/soft-deleted |
| `ForbiddenError` | 403 | `"You do not have permission to perform this action."` | Ownership/permission gates and unfollowing a non-followed shop |
| `UnauthorizedError` | 401 | `"Authentication is required."` | Falsy `userId` in controller/service |

---

## OpenAPI vs implementation discrepancies

OpenAPI documents all **5** follow operations under tag **`Shop follows`** at the exact same paths as runtime:

- `POST /api/v1/shops/follows`
- `GET /api/v1/shops/follows/followers`
- `GET /api/v1/shops/follows/following`
- `GET /api/v1/shops/follows/is-following`
- `DELETE /api/v1/shops/follows/{shop_id}`

### Verified consistent items

- **Status codes match runtime on all 5 endpoints:**
  - `POST`: OpenAPI `201, 400, 401, 409, 500` — matches (FK errors on unknown shop are `500`, consistent with `404` not being listed).
  - `GET /followers`: OpenAPI `200, 400, 401, 403, 404, 500` — matches.
  - `GET /following`: OpenAPI `200, 400, 401, 500` — matches.
  - `GET /is-following`: OpenAPI `200, 400, 401, 500` — matches.
  - `DELETE /api/v1/shops/follows/{shop_id}`: OpenAPI `200, 400, 401, 403, 500` (no `404`) — matches runtime `403`-for-not-following behavior.
- **Success messages:** all `2xx` `message` literals match runtime controller strings (`"Shop followed successfully."`, `"Shop followers retrieved successfully."`, `"Followed shops retrieved successfully."`, `"Follow status retrieved successfully."`, `"Shop unfollowed successfully."`).
- **Response shapes:** `POST` `data.required` is `["id","user_id","shop_id","followed_at"]` (matches); `GET /followers` items require `["id","user","followed_at"]` with `user.required = ["id","display_name"]` and `data.required = ["data","meta"]` (matches); `GET /following` items require `["id","shop","followed_at"]` with `shop` `{ id, display_name }` (matches); `is-following` and unfollow `DELETE` `data` are typed `boolean` (matches).

### Behavioral discrepancies / undocumented semantics

1. **`DELETE /shops/follows/{shop_id}` reuses `shop.delete_self` and returns `403` when not following:**
   - OpenAPI's `403` description refers generically to permission denial; it does not state that **not currently following the shop also returns `403`** (`ForbiddenError`), nor that unfollow permission is tied to `shop.delete_self` (a shop management permission). With seeded RBAC all roles have `shop.delete_self`, so the practical cause of `403` is almost always "not following this shop".

2. **`POST` error causes and soft-deleted targets:**
   - OpenAPI lists `409` and `500` correctly, but descriptions do not convey that `409` arises from a DB unique constraint (so concurrent double-follows safely return one `201` and one `409`), that a **nonexistent `shop_id` produces `500` `"Unable to follow the shop."`** (FK violation, not `400`/`404`), and that **soft-deleted shops can still be followed** (`201`).

3. **Owner-only `GET /followers` and soft-deleted user inclusion:**
   - `GET /followers` OpenAPI `404` can be triggered either by shop-not-found (`"The requested shop was not found."`) **or** by caller-user-not-found (`"No Zhantila account..."`), and `403` includes non-ownership (even for admins/superadmins with `shop.read_one`). None of this ownership restriction is visible from OpenAPI `security: sessionCookie` alone.
   - Soft-deleted follower accounts are included in `data[].user` (profile lookup has no `deleted_at` filter) — OpenAPI gives no indication that a follower's profile can belong to a deleted account. Similarly, `GET /following` includes **soft-deleted shops** in `data[].shop` (and omits any `is_closed`/`status` indicator that might hint at it).

4. **Unfiltered pagination `total` vs filtered item array:**
   - Both list endpoints apply `.filter(...)` after fetching the page's `shop_follows` rows (dropping any row whose profile/shop is missing from the batch lookup). `meta.total` is the raw `shop_follows` count, not the length of filtered items across all pages. Under current FK `ON DELETE CASCADE` constraints and unfiltered profile/shop lookups this filter is practically a no-op, so it rarely causes visible page-size shrinkage — worth knowing if rows are ever inserted without FKs enforced.
