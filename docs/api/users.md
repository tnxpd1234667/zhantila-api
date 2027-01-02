# Users & Authentication API

Covers Keycloak login/registration (`src/domains/users/routes/auth.route.ts`, mounted at `/auth`) and user management (`src/domains/users/routes/{get,update,delete}User*.ts`, mounted at `/api/v1/users`).

- Related docs: [README (index, conventions, RBAC)](./README.md) · [Shops](./shops.md) (shop services internally call `GetUsersService.getOneUser` to verify the caller)

## Contents

- [Authentication & sessions](#authentication--sessions)
- [Authorization summary](#authorization-summary)
- [Keycloak Authentication (`/auth`)](#keycloak-authentication-auth)
  - [`GET /auth/keycloak/register`](#get-authkeycloakregister)
  - [`GET /auth/keycloak/login`](#get-authkeycloaklogin)
  - [`GET /auth/keycloak/callback`](#get-authkeycloakcallback)
- [User Management (`/api/v1/users`)](#user-management-apiv1users)
  - [`GET /api/v1/users/me`](#get-apiv1usersme)
  - [`PATCH /api/v1/users/me`](#patch-apiv1usersme)
  - [`DELETE /api/v1/users/me`](#delete-apiv1usersme)
  - [`GET /api/v1/users`](#get-apiv1users)
  - [`GET /api/v1/users/{id}`](#get-apiv1usersid)
  - [`DELETE /api/v1/users/{id}`](#delete-apiv1usersid)
  - [`PATCH /api/v1/users/{id}/role`](#patch-apiv1usersidrole)
- [Domain error reference](#domain-error-reference)
- [OpenAPI vs implementation discrepancies](#openapi-vs-implementation-discrepancies)

---

## Authentication & sessions

- **Session cookie:** `zhantila_session` — `httpOnly`, `sameSite: "lax"`, `path: "/"`, `secure` only when `NODE_ENV === "production"`, `maxAge` = 7 days.
- **Redis session:** stored under `session:<sessionId>` (TTL `SESSION_TTL_SECONDS`, default `604800` seconds = 7 days). Stored JSON:
  `{ "userId": "<uuid>", "permissions": ["..."], "createdAt": <epoch-ms number>, "authorizationVersion": 1 }`.
- **`authenticate` middleware** runs on every `/api/v1/users` route (applied in `src/App.ts` via `app.use("/api/v1/users", authenticate.authenticate, ...)` for the read, update, and delete routers).
  - No cookie → `401` `{ "success": false, "message": "Unauthorized", "detail": "Authentication is required." }`.
  - Cookie present but Redis session missing/expired → plain `Error("Unauthorized")` → **`500`** `{ "success": false, "message": "The requested operation could not be completed", "detail": null }`.
- **`validate` middleware:** parses Zod schemas into `req.validated` (body → query → params order). Failure → `400` with `message: "Validation error"` and `detail: [{ path: "...", message: "..." }]`. Unknown keys are stripped. Authentication runs before validation.

## Authorization summary

Permission checks use `GetPermissionService.getPermission(userId, permission)` against **PostgreSQL** (session permissions cached in Redis are not consulted because `sessionId` is not passed). See the full role matrix in [README.md](./README.md#permissions-actually-checked-by-implemented-services).

| Permission | Default roles with grant |
|---|---|
| `user.read_self` | `customer`, `moderator`, `admin`, `superadmin` |
| `user.read_one` | `admin`, `superadmin` |
| `user.read_all` | `admin`, `superadmin` |
| `user.update_self` | `customer`, `moderator`, `admin`, `superadmin` |
| `user.delete_self` | `customer`, `moderator`, `admin`, `superadmin` |
| `user.delete` | `admin`, `superadmin` |
| `user.role_change` | `moderator`, `admin`, `superadmin` |

Common permission-failure response: **`403`** `{ "success": false, "message": "You do not have permission to perform this action.", "detail": null }` (`ForbiddenError`).

---

## Keycloak Authentication (`/auth`)

All three `/auth` routes are public (no `authenticate` middleware, no `validate` middleware). They rely on `openid-client` via `KeycloakClient` (`src/domains/users/identity-provider/keycloak/KeycloakClient.ts`), PKCE (`codeVerifier`), `nonce`, and opaque `state`.

### `GET /auth/keycloak/register`

Starts a **registration** Keycloak OIDC flow.

- **Authentication:** none.
- **Parameters:** none (any query params are ignored).
- **Behavior:**
  1. Calls `KeycloakClient.createAuthorizationUrl()` to generate `{ authorizationUrl, state, nonce, codeVerifier }`.
  2. Stores a Keycloak login transaction in Redis under `keycloak:login:<state>` with TTL **300 seconds** (5 minutes): `{ codeVerifier, nonce, createdAt: Date.now(), intent: "register" }`.
  3. Redirects the browser to `authorizationUrl`.
- **Success:** **`302` Found** with response header `Location: <keycloak-authorization-url>`. Body is not a domain JSON envelope. **No `zhantila_session` cookie is set here.**
- **Errors:**
  - **`500`** `{ "success": false, "message": "The requested operation could not be completed", "detail": null }` — if Keycloak discovery/URL generation fails or Redis write fails (non-`ApplicationError`).

**Example:**

```http
GET /auth/keycloak/register HTTP/1.1
```

```http
HTTP/1.1 302 Found
Location: https://keycloak.example.com/realms/zhantila/protocol/openid-connect/auth?...&state=...
```

---

### `GET /auth/keycloak/login`

Starts a **login** Keycloak OIDC flow. Identical mechanics to `/register`, except the Redis transaction is stored with `intent: "login"`.

- **Authentication:** none.
- **Parameters:** none.
- **Success:** **`302` Found** with `Location: <keycloak-authorization-url>` header. No cookie set.
- **Errors:** **`500`** generic body on Keycloak/Redis failure.

---

### `GET /auth/keycloak/callback`

OAuth2/OIDC redirect target that completes login or registration depending on the `intent` stored with the `state` transaction.

- **Authentication:** none (uses `state` transaction in Redis).
- **Query parameters** (read directly from `req.originalUrl` — **no Zod validation**):

| Name | Type | Required by runtime? | Notes |
|---|---|---|---|
| `state` | string | **Effectively yes, but missing returns `500`** | Looked up via `GETDEL` (`consumeKeycloak`), so each transaction is single-use. OpenAPI marks `state` required. |
| `code` | string | Required on success | Missing (with or without `error`) throws plain `Error` → **`500`**. |
| `error` | string | Optional | Only read inside the missing-`code` branch; even when present (`?error=access_denied`), the error thrown is a plain `Error` → **`500`**, not `400`. |

- **Execution flow:**
  1. Reads `process.env.KEYCLOAK_CALLBACK_URL`. If unset → `Error("Missing KEYCLOAK_CALLBACK_URL")` → **`500`**. Builds a `URL` from `KEYCLOAK_CALLBACK_URL` and copies only `req.originalUrl`'s query string onto it.
  2. Extracts `state` and `code` from that URL:
     - Falsy `state` → `Error("Missing Keycloak state")` → **`500`**.
     - Falsy `code` → `Error("Keycloak authentication failed: <error>")` (if `error` param exists) or `Error("Missing Keycloak authorization code")` → **`500`**.
  3. `consumeKeycloak(state)` (`GETDEL keycloak:login:<state>`). Missing/expired/already-consumed state → `Error("Keycloak login transaction expired or already consumed")` → **`500`**.
  4. `KeycloakClient.exchangeAuthorizationCode(callbackUrl, codeVerifier, state, nonce)` exchanges code and validates the ID token (signature/issuer/audience/nonce via `openid-client`). Failure to exchange or return an ID token throws plain errors → **`500`**. (`tokens.claims()` falsy → `Error("Keycloak did not return an ID token")` → `500`.)
  5. Reads string claims `sub`, `email`, `email_verified`, `given_name`, `family_name`, `name` (`?? preferred_username` as `displayName`):
     - Missing/empty `sub` → `400` `InvalidIdentityError` with message `"Keycloak did not return a subject claim"`.
     - Missing/empty `email` → `400` `InvalidIdentityError` with message `"Keycloak did not return an email claim"`.
     - Note: `email_verified` is extracted into `identity.emailVerified`, but **neither login nor registration rejects unverified emails**.
  6. Branches on `intent` (`transaction.intent ?? "login"`):
     - **`register`:** calls `CreateUserService.createUser({ ...identity, locationId: DEFAULT_LOCATION_ID })` where `DEFAULT_LOCATION_ID = "10000000-0000-4000-8000-000000000002"` (hardcoded in `auth.controller.ts`).
     - **`login`:** calls `AuthService.handleLogin(identity)`.
- **Registration (`intent = "register"`) details (`CreateUserService`):**
  1. Validates `subject` and `email` non-empty (`"Keycloak did not provide a subject claim"` / `"Keycloak did not provide an email claim"`, `400` — normally already checked in step 5).
  2. Checks `findByKeycloakSubject(input.subject)` (**includes soft-deleted users**). Found → **`409`** `UserAlreadyExistsError` (`"A user with this identity already exists. Please log in instead."`).
  3. `displayName` = trimmed `[firstName, lastName].filter(nonBlank).join(" ")`, falling back to `displayName?.trim()`, then falling back to `email`.
  4. Generates a **10-character `ref_code`** from alphabet `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (excludes ambiguous `I,O,0,1`). Checks `refCodeExists` up to 3 times per transaction; if still colliding, throws `ApplicationError` **`500`** `"Unable to generate a unique reference code. Please try again."` (internal code `REF_CODE_GENERATION_FAILED`).
  5. Inside a Postgres transaction: inserts `users` row (`keycloak_subject`, `email` — case-preserved and unique case-sensitively, `display_name`, `ref_code`, `location_id = DEFAULT_LOCATION_ID`, `deleted_at = NULL`), finds seeded role `customer` (missing → **`500`** `"The customer platform role is not configured."`), inserts one `platform_user_roles` row, and loads permission strings via user-role joins.
  6. Retry loop around up to **3 full transactions**: retries only on `UniqueConstraintError` caused by `ref_code` (`ref_code`/`refCode` in `error.fields`); non-ref-code unique constraint failures (`email`, `keycloak_subject`) → immediately throw **`409`** `UserAlreadyExistsError` after rollback. A `ref_code` race collision on the 3rd attempt also throws **`409`** `UserAlreadyExistsError`. Any other non-unique DB error (e.g. `location_id` FK missing) propagates as non-`ApplicationError` → **`500`** generic body.
  7. **Commits the Postgres transaction first**, then writes the Redis session (`sessionId = randomUUID()`). If Redis `storeSession` fails, throws **`503`** `SessionCreationError` (`"Your account was created, but a session could not be created. Please log in."`) — **the user account remains committed in Postgres** even though the client sees an error. Retrying registration with the same Keycloak subject then yields `409` (must use `/auth/keycloak/login` instead).
- **Login (`intent = "login"`) details (`AuthService.handleLogin`):**
  1. `findByKeycloakSubject(identity.subject)` (**includes soft-deleted users**). Missing → **`404`** `UserNotFoundError` (`"No Zhantila account was found for this identity. Please register."`).
  2. Loads `permissions` from Postgres (`getUserPermissions`: joins user role → role permissions → permissions).
  3. Stores Redis session (`sessionId = randomUUID()`, `createdAt: Date.now()`). Redis failure → **`503`** `SessionCreationError` (`"Your account was created, but a session could not be created. Please log in."` — note the message says "created" even for login!).
- **Success responses** (both set cookie `zhantila_session=<sessionId>`):

  **`200` (login):**

  ```json
  {
    "success": true,
    "message": "Login successful",
    "data": {
      "id": "7d9e2c10-1234-4abc-8def-0123456789ab",
      "email": "selam@example.com",
      "displayName": "Selam Tesfaye",
      "refCode": "K7M2P9X4TQ",
      "locationId": "10000000-0000-4000-8000-000000000002",
      "createdAt": "2026-12-20T09:15:30.000Z",
      "updatedAt": "2026-12-20T09:15:30.000Z"
    }
  }
  ```

  **`201` (registration):** identical shape, `message` is `"Registration successful"`.

  `data` fields (camelCase, unlike the snake_case user-management responses):

| Field | Type | Notes |
|---|---|---|
| `id` | string (UUID) | Zhantila user UUID (not Keycloak `sub`) |
| `email` | string | From Keycloak `email` claim |
| `displayName` | string | Stored `display_name` |
| `refCode` | string \| null | Always generated at registration (`10` chars); type nullable |
| `locationId` | string (UUID) | Set to `DEFAULT_LOCATION_ID` on registration |
| `createdAt` | string (ISO date-time) | |
| `updatedAt` | string (ISO date-time) | |

- **Errors summary:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Keycloak did not return a subject claim"` | ID token lacks non-empty string `sub` |
| 400 | `"Keycloak did not return an email claim"` | ID token lacks non-empty string `email` |
| 404 | `"No Zhantila account was found for this identity. Please register."` | `intent=login` and no `users` row with that `keycloak_subject` |
| 409 | `"A user with this identity already exists. Please log in instead."` | `intent=register` with existing `keycloak_subject` (even soft-deleted), duplicate `email`, or persistent `ref_code` unique conflict |
| 500 | `"The requested operation could not be completed"` | Missing `KEYCLOAK_CALLBACK_URL`; missing `state`; missing `code`; `error` query param present without `code`; expired/consumed/unknown `state`; token exchange failure; missing ID token; ref-code pre-check exhaustion (`"Unable to generate a unique reference code. Please try again."` is also `500`); unwrapped DB error |
| 503 | `"Your account was created, but a session could not be created. Please log in."` | Redis session write failed after user lookup (login) or after user transaction commit (registration) |

---

## User Management (`/api/v1/users`)

All endpoints below pass through `authenticate` in `App.ts`. Route order inside routers places `/me` before `/:id` where relevant, and Express path-to-regexp treats `/me` separately from `/` and `/:id/role`.

Shared read-model `data` mapper (`toGetOneUserResponse` in `src/domains/users/controllers/getUsers.controller.ts`) for `GET /users/me`, `GET /users/:id`, and each item of `GET /users`:

| Field | Type | Notes |
|---|---|---|
| `id` | string (UUID) | User ID |
| `keycloak_subject` | string | Keycloak `sub` claim |
| `email` | string | Stored email (case-sensitive column) |
| `display_name` | string | Display name |
| `ref_code` | string \| null | Always present as a key at runtime (OpenAPI omits it from `required`) |
| `location_id` | string (UUID) | User's `location_id` (DB `allowNull: false`) |
| `userRoleIds` | array of string (UUID) | **IDs of `platform_user_roles` rows** (`PlatformUserRoles.id`), **not** `platform_roles` IDs. Derived by mapping the included `platformUserRoles` association. |
| `created_at` | string (ISO date-time) | |
| `updated_at` | string (ISO date-time) | |

> **Deleted users & `userRoleIds`:** soft-deleting a user hard-deletes their `platform_user_roles` row(s). Therefore a soft-deleted user fetched via `getDeletedUsers=true` has `userRoleIds: []` (and loses all permissions through `GetPermissionService`, which joins via `platform_user_roles`).

### `GET /api/v1/users/me`

Returns the authenticated user's own non-deleted profile.

- **Authentication:** required (`authenticate` via router mount).
- **Permissions:** `user.read_self` (all roles). No ownership query parameter needed (`userId` is caller).
- **Params / Body:** none (query params ignored — route has no `validate`).
- **Behavior:**
  1. Controller reads `req.user?.userId ?? req.user?.id` (falsy → `401` `"Authentication is required."`).
  2. Service calls `getOneUser(userId, userId, false, true)`: checks `user.read_self` (`403` if missing), queries `users` where `id = userId` and `deletedAt: null` with included `platformUserRoles` (`required: false`). Not found → `404` `UserNotFoundError` (`"No Zhantila account was found for this identity. Please register."` — generic message reused for deleted/missing profile).
  3. Neither `GetUsersService.getOneUser` nor `GetUsersRepository` wraps unexpected database errors in `UserReadError` — a database failure propagates as a non-`ApplicationError` and returns generic `500` (`"The requested operation could not be completed"`). (`UserReadError` is only thrown by `getPublicProfilesByIds`, which serves internal enrichment in location-requests and shop-follows.)
- **Success (`200`):** `message: "User retrieved successfully."`

  ```json
  {
    "success": true,
    "message": "User retrieved successfully.",
    "data": {
      "id": "7d9e2c10-1234-4abc-8def-0123456789ab",
      "keycloak_subject": "f0c3a111-8b22-4d77-9e91-2a6c1b4d9e10",
      "email": "selam@example.com",
      "display_name": "Selam Tesfaye",
      "ref_code": "K7M2P9X4TQ",
      "location_id": "10000000-0000-4000-8000-000000000002",
      "userRoleIds": ["9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d"],
      "created_at": "2026-12-20T09:15:30.000Z",
      "updated_at": "2026-12-20T09:15:30.000Z"
    }
  }
  ```

- **Errors:** `401` (`"Unauthorized"` missing cookie / `"Authentication is required."` falsy `userId`), `403` (`ForbiddenError`), `404` (`UserNotFoundError` if caller is missing or soft-deleted), `500` generic `"The requested operation could not be completed"` (DB failure or expired Redis session).

---

### `PATCH /api/v1/users/me`

Updates the authenticated user's own profile. Only `display_name` and `location_id` can be changed.

- **Authentication:** required (`authenticate`).
- **Middleware order:** `authenticate` → `validate({ body: updateUserSchema })` → controller.
- **Permissions:**
  1. `user.update_self` (all roles) — checked first in `UpdateUsersService.updateUser` → `403` if missing.
  2. Inside transaction calls `getOneUser(userId, userId, false, true, transaction)` which also requires `user.read_self` and non-deleted user (`403`/`404`).
- **Request body** (`src/domains/users/request-schemas/updateUsers.schema.ts`):

| Field | Type | Required | Constraints |
|---|---|---|---|
| `display_name` | string | Optional* | `.trim().min(1).max(255)`. Leading/trailing whitespace stripped; `""` or `"   "` fails `min(1)`. |
| `location_id` | string (UUID) | Optional* | Must be a valid UUID. **Not nullable** (`null` → `400`); cannot be cleared to `null` via this endpoint. |

  \* At least one field must be provided: schema refine message `"At least one field must be provided."`, path `["display_name"]` (`detail: [{ "path": "display_name", "message": "At least one field must be provided." }]`). Unknown fields (like `email` or `ref_code`) are silently stripped by Zod — if you send `{"email": "new@x.com"}` only, stripping leaves `{}` and triggers the at-least-one-field `400`.

- **Behavior:**
  1. Opens a transaction, checks `user.update_self`, verifies caller via `getOneUser` (non-deleted).
  2. Builds update with only supplied fields (`displayName` if `display_name` provided; `locationId` if `location_id` provided), updates `users` where `id = userId` (via `UserUpdateRepository.updateUser`), returning updated model. Missing row from repo → `404` `UserNotFoundError`. Non-`ApplicationError` repository error (e.g. `location_id` FK violation because location does not exist) → **`500` `UserUpdateError`** (`"Unable to update the user profile."`) — note it is **not** validated via Locations service and a nonexistent `location_id` yields `500`, not `400`/`404`.
  3. Commits transaction. **Redis session is not updated** (though session stores `permissions`, not profile, so nothing stale except `updatedAt` isn't in session anyway).
- **Success (`200`):** `message: "User updated successfully."` — **smaller `data` object than GET responses** (`location_id` and `updated_at` only, no `email`/`userRoleIds`):

  ```json
  {
    "success": true,
    "message": "User updated successfully.",
    "data": {
      "id": "7d9e2c10-1234-4abc-8def-0123456789ab",
      "display_name": "Selam T.",
      "location_id": "10000000-0000-4000-8000-000000000002",
      "updated_at": "2026-12-21T14:22:05.123Z"
    }
  }
  ```

- **Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Invalid `display_name`, non-UUID or `null` `location_id`, or `{}` body (see `detail` array) |
| 401 | `"Unauthorized"` / `"Authentication is required."` | Missing session cookie / missing `req.user` |
| 403 | `"You do not have permission to perform this action."` | Lacking `user.update_self` or `user.read_self` |
| 404 | `"No Zhantila account was found for this identity. Please register."` | Caller user row missing or soft-deleted |
| 500 | `"Unable to update the user profile."` | Non-AppError DB failure in repository (e.g. nonexistent `location_id` FK violation, DB error) |
| 500 | `"The requested operation could not be completed"` | Expired Redis session cookie |

---

### `DELETE /api/v1/users/me`

Soft-deletes the authenticated user (`users.deleted_at = now`) and **hard-deletes** their `platform_user_roles` assignment row(s). Does **not** delete the Redis session or clear the cookie.

- **Authentication:** required (`authenticate`). Route has no `validate`.
- **Permissions:** `user.delete_self` (all roles).
- **Behavior:** calls `DeleteUserService.deleteUser(userId, true)` with `paramUserId` undefined → service targets `userId`.
  1. Checks `user.delete_self` → `403` if false.
  2. Looks up caller's `platform_user_roles` `roleId` via `getUserPlatformRoleId(userId)` (findOne, no `deletedAt` check on user here). If no role assignment row exists → **`404` `UserRoleAssignmentNotFoundError`** (`"The user role assignment was not found."`) — **note:** deletion fails with `404` and does NOT soft-delete the user if the user has no role row!
  3. In one Postgres transaction: updates `users` setting `deletedAt = new Date()` where `id = userId` (returns boolean from affected row count), then `PlatformUserRoles.destroy({ where: { userId, roleId }, transaction })` (hard delete filtered by **both** `userId` and the `roleId` read in step 2). A repository exception or `false` return from either delete throws `UserDeletionError` or `UserRoleDeletionError` (`500`); the service catch block rolls back its owned transaction and rethrows the original error unchanged.
  4. Returns `{ deleted: true }`.
- **Success (`200`):**

  ```json
  {
    "success": true,
    "message": "User deleted successfully.",
    "data": { "deleted": true }
  }
  ```

- **Errors:**
  - `403` `"You do not have permission to perform this action."` (missing `user.delete_self`)
  - `404` `"The user role assignment was not found."` (user has no `platform_user_roles` row; can also happen on a second delete attempt after first soft-delete already removed role row — though permission `user.delete_self` for that user is now gone too, so a second self-delete typically hits `403` first because `getPermission` joins `platform_user_roles` which was deleted!)
  - `500` `"Unable to delete the user."` / `"Unable to delete the user role assignment."` / generic 500.

  > **Second self-delete detail:** after the first self-delete, the user's `platform_user_roles` rows are gone. A subsequent call with the still-valid Redis session fails `getPermission(userId, "user.delete_self")` → **`403` `ForbiddenError`**, not `404` and not `200`.

---

### `GET /api/v1/users`

Paginated search/filter over users, sorted by creation timestamp.

- **Authentication:** required (`authenticate` router mount).
- **Middleware order:** `authenticate` → `validate({ query: getAllUsersSchema })` → controller.
- **Permissions:** `user.read_all` (`admin` and `superadmin` only) — checked in `GetUsersService.getAllUsers`. `customer` and `moderator` receive **`403`**, even when trying to list just themselves.
- **Query parameters** (`src/domains/users/request-schemas/getUsers.schema.ts`):

| Parameter | Type | Required | Default | Constraints / meaning |
|---|---|---|---|---|
| `page` | integer (coerced from string) | No | `1` | `>= 1`. Offset = `(page - 1) * limit`. |
| `limit` | integer (coerced from string) | No | `10` | `1` to `100`. |
| `order` | string enum `"asc"` \| `"desc"` | No | `"desc"` | Sort direction on `users.created_at`. |
| `search` | string | No | — | `.trim().max(100)`. Note: **no `.min(1)`** — whitespace-only string trims to `""` and passes Zod! Repository checks truthiness/non-empty before applying `Op.iLike` (see note below). Matches `display_name` OR `email` case-insensitively (`ILIKE %term%`). |
| `location_id` | string (UUID) | No | — | Exact match on `users.location_id`. Non-UUID → `400`. |
| `getDeletedUsers` | boolean string (`"true"`/`"false"`) | No | `false` | CamelCase name. `true` includes soft-deleted users; `false` filters `deletedAt: null`. Any value other than `"true"`/`"false"` → `400`. |

  > **Empty `search` is ignored:** `search` is `z.string().trim().max(100).optional()` (no `.min(1)`), so `search=` or a whitespace-only value passes validation and trims to `""`. The repository computes `const searchTerm = search?.trim()` and builds the `Op.or` `iLike` condition on `displayName` / `email` (`%${searchTerm}%`) only when that trimmed string is non-empty, so an empty or whitespace-only `search` applies no text filter. OpenAPI also lists `maxLength: 100` with no `minLength` — consistent.

- **Repository details (`getUsers.repository.ts`):** `findAndCountAll` with `distinct: true` (including `platformUserRoles` with `required: false`), `where.deletedAt = null` unless `getDeletedUsers`, `order: [["createdAt", order === "asc" ? "ASC" : "DESC"]]`, `limit`, `offset`. Neither `getAllUsers` in the service nor `getUsers.repository.ts` catches database errors — unexpected DB failures propagate unwrapped as generic `500` (`"The requested operation could not be completed"`).
- **Success (`200`):** `meta` is **inside `data`**. Items use the shared read mapper above (soft-deleted users appear with `userRoleIds: []`).

  ```json
  {
    "success": true,
    "message": "Users retrieved successfully.",
    "data": {
      "data": [
        {
          "id": "7d9e2c10-1234-4abc-8def-0123456789ab",
          "keycloak_subject": "f0c3a111-8b22-4d77-9e91-2a6c1b4d9e10",
          "email": "selam@example.com",
          "display_name": "Selam Tesfaye",
          "ref_code": "K7M2P9X4TQ",
          "location_id": "10000000-0000-4000-8000-000000000002",
          "userRoleIds": ["9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d"],
          "created_at": "2026-12-20T09:15:30.000Z",
          "updated_at": "2026-12-20T09:15:30.000Z"
        }
      ],
      "meta": { "page": 1, "limit": 10, "total": 1 }
    }
  }
  ```

- **Errors:**
  - `400` `"Validation error"` (`page < 1`, `limit > 100`, non-UUID `location_id`, invalid `order` or `getDeletedUsers`)
  - `401` missing cookie / middleware auth failure
  - `403` `"You do not have permission to perform this action."` (missing `user.read_all`)
  - `500` `"The requested operation could not be completed"` (generic 500: DB failure in `getAllUsers` or expired Redis session — neither `getAllUsers` nor its repository wraps DB errors in `UserReadError`)

---

### `GET /api/v1/users/{id}`

Fetches one user by UUID. Requires `user.read_one` **even if `{id}` is your own user ID** (use `/users/me` for self-access with `user.read_self`).

- **Authentication:** required (`authenticate` router mount).
- **Middleware order:** `authenticate` → `validate({ params: getOneUserSchema, query: getOneUserSchema.pick({ getDeletedUsers: true }) })` → controller.
  - Because `getOneUserSchema` itself includes `id` and `getDeletedUsers`, `params` parse gets default `getDeletedUsers: false` (ignored by controller for query) and `query` parse gets default `getDeletedUsers: false`.
- **Permissions:**
  - Controller hardcodes `isSelf = false` (`GetUsersController.getOneUser` calls `this.getUsersService.getOneUser(actorUserId, paramUserId, getDeletedUsers, false)`). Permission is therefore always **`user.read_one`** (`admin`, `superadmin`).
  - This means a `customer` or `moderator` calling `GET /api/v1/users/<their-own-id>` receives **`403`**, whereas `GET /api/v1/users/me` succeeds. OpenAPI only declares `sessionCookie` security and cannot express this distinction.
- **Path parameters:**

| Name | Type | Required | Constraints |
|---|---|---|---|
| `id` | string (UUID) | Yes | `z.uuid()`. Non-UUID → `400 Validation error`. |

- **Query parameters:**

| Name | Type | Required | Default | Notes |
|---|---|---|---|---|
| `getDeletedUsers` | `"true"` \| `"false"` | No | `false` | When `"true"`, service passes `getDeletedUsers = true` to repo and **skips** `deletedAt: null` filter. Requires `user.read_one` regardless. |

- **Behavior:**
  1. Checks `user.read_one` → `403` if missing.
  2. Repo looks up `users` by `id` (with `deletedAt: null` unless `getDeletedUsers`) including `platformUserRoles` (`required: false`). Missing → **`404` `UserNotFoundError`** (`"No Zhantila account was found for this identity. Please register."`).
- **Success (`200`):** `message: "User retrieved successfully."`, `data` = shared read mapper (see example under [`GET /api/v1/users/me`](#get-apiv1usersme)). For a soft-deleted user fetched with `getDeletedUsers=true`, `data.deleted_at` is **not included** and `userRoleIds` is `[]`.
- **Errors:**
  - `400` `"Validation error"` (non-UUID `id` or invalid `getDeletedUsers` value)
  - `401` missing cookie / `"Authentication is required."`
  - `403` `"You do not have permission to perform this action."` (missing `user.read_one` — including customers looking up their own ID here)
  - `404` `"No Zhantila account was found for this identity. Please register."` (well-formed UUID with no matching user, or soft-deleted user with `getDeletedUsers=false`)
  - `500` `"The requested operation could not be completed"` (generic 500: DB failure or expired Redis session — `getOneUser` does not wrap DB errors in `UserReadError`)

---

### `DELETE /api/v1/users/{id}`

Soft-deletes another user (`users.deleted_at`) and hard-deletes their `platform_user_roles` rows.

- **Authentication:** required (`authenticate` router mount).
- **Middleware order:** `authenticate` → `validate({ params: getOneUserSchema.pick({ id: true }) })` → controller.
- **Permissions:** `user.delete` (`admin` and `superadmin`) — checked in service **before** any target lookup or hierarchy check.
- **Path parameters:** `id` (string UUID, required, `z.uuid()`).
- **Important authorization & hierarchy facts:**
  - **No `checkRoleHierarchy` check is performed on delete!** An `admin` (`user.delete`) can soft-delete another `admin` or even a `superadmin` as long as they hold `user.delete` (seed grants `user.delete` to `admin` and `superadmin` — weights are not consulted in `DeleteUserService`). Also self-deletion via `DELETE /users/{your-own-id}` works if you hold `user.delete` (it does not route to `delete_self` permission).
- **Behavior (`DeleteUserService.deleteUser(userId, false, paramUserId)`):**
  1. Checks `user.delete` → `403` if false.
  2. `paramUserId` missing/falsy → `400` `INVALID_USER_ID` `"Invalid user id."` (normally unreachable because Zod `z.uuid()` runs first).
  3. `getUserPlatformRoleId(targetUserId)` → if target user does not exist or has **no role assignment row** (including already-soft-deleted users whose role rows were removed) → **`404` `UserRoleAssignmentNotFoundError`** (`"The user role assignment was not found."`) — **not** `UserNotFoundError`!
  4. Transaction: updates `users.deletedAt = new Date()` for `id = targetUserId` (`false` affected-row result → `UserDeletionError` `500`). Then `PlatformUserRoles.destroy({ where: { userId: targetUserId, roleId } })` hard-deletes the assignment matching the `roleId` read in step 3 (`false` row count → `UserRoleDeletionError` `500`). The service rolls back its owned transaction on failure and rethrows the original error unchanged. Returns `true` on success.
  5. Does **not** delete the target's Redis sessions — their existing session cookie still authenticates until Redis TTL expires, though permission lookups now return false (no role row) and `getOneUser` self lookups return `404`.
- **Success (`200`):**

  ```json
  {
    "success": true,
    "message": "User deleted successfully.",
    "data": { "deleted": true }
  }
  ```

- **Errors:**

| Status | Exact `message` | Cause |
|---:|---|---|
| 400 | `"Validation error"` | Non-UUID `id` |
| 401 | `"Unauthorized"` | Missing session cookie |
| 403 | `"You do not have permission to perform this action."` | Caller lacks `user.delete` (e.g. customer/moderator) |
| 404 | `"The user role assignment was not found."` | Target UUID nonexistent, user has no role row, or user already soft-deleted (role row removed) |
| 500 | `"Unable to delete the user."` / `"Unable to delete the user role assignment."` | DB update/delete failure in transaction |
| 500 | `"The requested operation could not be completed"` | Expired Redis session |

---

### `PATCH /api/v1/users/{id}/role`

Changes a target user's platform role (`platform_user_roles.role_id`). Body field names are **camelCase** (`oldRoleName`, `newRoleName`), and both must be role **names** (e.g. `"customer"`), not role UUIDs.

- **Authentication:** required (`authenticate` router mount).
- **Middleware order:** `authenticate` → `validate({ params: updateUserParamsSchema, body: updateUserRoleSchema })` → controller.
- **Path parameters:**

| Name | Type | Required | Constraints |
|---|---|---|---|
| `id` | string (UUID) | Yes | Target user UUID. `z.uuid()`. |

- **Request body** (`updateUserRoleSchema`):

| Field | Type | Required | Constraints |
|---|---|---|---|
| `oldRoleName` | string | Yes | `.trim().min(1).max(100)` — the role name you assert the target currently holds. Exact match against `platform_roles.name` (case-sensitive, e.g. `"customer"`, not `"Customer"`). |
| `newRoleName` | string | Yes | `.trim().min(1).max(100)` — role to assign. Exact match against `platform_roles.name`. |

- **Exact check sequence (`UpdateUsersService.updateUserRole`)** — order matters for which error you see:

| Step | Check | Failure status & message |
|---:|---|---|
| 1 | `userId` non-empty | `401` `"Authentication is required."` |
| 2 | Permission `user.role_change` | `403` `"You do not have permission to perform this action."` (`customer` fails here) |
| 3 | Actor's current `platform_user_roles` row (`getUserPlatformRoleId(userId)`) | `404` `"The user role assignment was not found."` |
| 4 | `getRoleId(newRoleName)` (look up role by exact name) | `404` `"The platform role \"<newRoleName>\" was not found."` (`RoleNotFoundError` with custom message) |
| 5 | Target's current role ID (`getUserPlatformRoleId(paramUserId)`) — nonexistent user also has none | `404` `"The user role assignment was not found."` |
| 6 | `getRoleId(oldRoleName)` | `404` `"The platform role \"<oldRoleName>\" was not found."` |
| 7 | `oldRoleId === targetCurrentRoleId` (asserted `oldRoleName` must match target's actual current role) | `404` `"The user role assignment was not found."` (same generic role-assignment message — does not tell you it's a mismatch!) |
| 8 | Target user-role record lookup (`getUserRole(paramUserId, targetCurrentRoleId)`) | `404` `"The user role assignment was not found."` |
| 9 | `checkRoleHierarchy(actorRoleId, newRoleId, targetCurrentRoleId)` — both `newRoleWeight < actorWeight` AND `targetCurrentWeight < actorWeight` | `403` `"You do not have permission to perform this action."` |
| 10 | Update `platform_user_roles` row's `roleId` to `newRoleId` inside transaction | `404` if row vanished; `500` `"Unable to update the user role."` on DB failure |

  - Note step 4 happens **before** target existence and `oldRoleName` checks: passing a nonexistent `newRoleName` returns `"The platform role \"...\" was not found."` even if target user doesn't exist.
  - Seeded permissions `user.role_change_admin` and `user.role_change_superadmin` are **never** checked here; `user.role_change` + `weight` comparison alone govern access.
  - Effective role permissions in Postgres change immediately, and domain permission checks query Postgres on every call. However, **Redis session `permissions` cached at login are not refreshed**, so endpoints/features that read cached session permissions (when `sessionId` is passed to `GetPermissionService`) see stale permissions until the user logs in again.

- **Success (`200`):** returns the `platform_user_roles` record ID and new role ID.

  ```json
  {
    "success": true,
    "message": "User role updated successfully.",
    "data": {
      "user_role_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
      "role_id": "4c6f6a90-2d21-4e2b-9a22-58c5c0b9e101"
    }
  }
  ```

  Example request body to promote a `customer` to `moderator` (as `admin` weight 3 or `superadmin` weight 4):

  ```json
  { "oldRoleName": "customer", "newRoleName": "moderator" }
  ```

- **Errors:** all statuses in the step table above plus `400` `"Validation error"` (non-UUID `id`, empty `oldRoleName`/`newRoleName`, length > 100, missing fields) and `401` missing cookie.

---

## Domain error reference

Exact `ApplicationError` definitions in `src/domains/users/errors/user.errors.ts` and `src/cross-cutting/authorization/errors/authorization.errors.ts` (remember `code` is server-side only):

| Class | Status | Server `code` | Default `message` |
|---|---:|---|---|
| `UserAlreadyExistsError` | 409 | `USER_ALREADY_EXISTS` | `"A user with this identity already exists. Please log in instead."` |
| `UserNotFoundError` | 404 | `USER_NOT_FOUND` | `"No Zhantila account was found for this identity. Please register."` |
| `UnauthorizedError` | 401 | `UNAUTHORIZED` | `"Authentication is required."` |
| `ForbiddenError` | 403 | `FORBIDDEN` | `"You do not have permission to perform this action."` |
| `CustomerRoleNotFoundError` | 500 | `CUSTOMER_ROLE_NOT_FOUND` | `"The customer platform role is not configured."` |
| `SessionCreationError` | 503 | `SESSION_CREATION_FAILED` | `"Your account was created, but a session could not be created. Please log in."` |
| `InvalidIdentityError` | 400 | `INVALID_IDENTITY` | (custom message passed by caller) |
| `UserRoleAssignmentNotFoundError` | 404 | `USER_ROLE_ASSIGNMENT_NOT_FOUND` | `"The user role assignment was not found."` |
| `UserUpdateError` | 500 | `USER_UPDATE_FAILED` | `"Unable to update the user profile."` |
| `UserRoleUpdateError` | 500 | `USER_ROLE_UPDATE_FAILED` | `"Unable to update the user role."` |
| `UserDeletionError` | 500 | `USER_DELETION_FAILED` | `"Unable to delete the user."` |
| `UserRoleDeletionError` | 500 | `USER_ROLE_DELETION_FAILED` | `"Unable to delete the user role assignment."` |
| `UserReadError` | 500 | `USER_READ_FAILED` | `"Unable to retrieve users."` — thrown only by `getPublicProfilesByIds` (internal enrichment for location-requests / shop-follows), **not** by `/users/me`, `/users`, or `/users/:id` |
| `RoleNotFoundError` (cross-cutting) | 404 | `ROLE_NOT_FOUND` | `"The requested platform role was not found."` (role-change passes custom `` `The platform role "${name}" was not found.` ``) |
| `ApplicationError` (`ref_code` exhaustion) | 500 | `REF_CODE_GENERATION_FAILED` | `"Unable to generate a unique reference code. Please try again."` |

Additional DB schema facts affecting user errors:
- `users.keycloak_subject` UNIQUE (case-sensitive), `users.email` UNIQUE (case-sensitive; separate non-unique `LOWER(email)` index for lookups only — so `"A@x.com"` and `"a@x.com"` can coexist in DB, though Keycloak email casing comes from claims), `users.ref_code` UNIQUE nullable (`VARCHAR(10)`).
- `users.location_id` is `NOT NULL` with FK `locations.id` (default `ON DELETE NO ACTION` — a location referenced by any user **cannot be deleted** from `locations`; see [locations.md](./locations.md)).
- Soft-delete removes `platform_user_roles` rows via hard delete in the same transaction.

---

## OpenAPI vs implementation discrepancies

OpenAPI tags all routes in this file under `Users` (`/auth/keycloak/*` included). All 10 operations exist in `docs/openapi3.x.json`, and all 2xx `message` literals (`"Login successful"`, `"Registration successful"`, `"User retrieved successfully."`, `"User updated successfully."`, `"Users retrieved successfully."`, `"User role updated successfully."`, `"User deleted successfully."`) match runtime strings.

### 1. `GET /auth/keycloak/callback` error codes and parameter requirements

| Aspect | OpenAPI (`/auth/keycloak/callback`) | Runtime implementation |
|---|---|---|
| `state` query parameter | Marked `required: true` | Route has **no `validate` middleware**. Missing `state` reaches `AuthService.handleKeycloakCallback` and throws plain `Error("Missing Keycloak state")` → **`500`**, never `400`. |
| `400` response | Documented with description `"The callback parameters or identity are invalid."` | Bad callback **parameters** (missing `code`, missing `state`, provider `error` param like `?error=access_denied`) all throw plain `Error` → **`500`**. Only missing `sub` or `email` claims return `400` (`InvalidIdentityError`). |
| Invalid/expired `state` (`404`/`400`) | `400` and `404` are documented | Expired, unknown, or already-consumed `state` throws `Error("Keycloak login transaction expired or already consumed")` → **`500`** (transaction TTL is 300s). |
| `404` response | Description: `"No Zhantila account exists for this identity."` | Matches `UserNotFoundError` on login of unknown `sub` (`"No Zhantila account was found for this identity. Please register."` — note wording differs: `"No Zhantila account was found..."` vs OpenAPI description `"No Zhantila account exists..."`, though OpenAPI error `message` is `z.string()` so not schema-invalid). `404` never occurs on registration. |
| `409` response | Listed | Returned on `intent=register` for duplicate `keycloak_subject` (including **soft-deleted** accounts — an important undocumented constraint: a soft-deleted user cannot re-register via Keycloak), duplicate `email` unique constraint, or non-retryable `ref_code` constraint. |
| `503` side effect | Listed | Accurate for Redis session write failure, but on registration the `users` row and role assignment are **already committed** before `503` is thrown. Undocumented. |
| `Set-Cookie` header | Not declared on `200`/`201` (`op.responses["200"].headers` undefined) | Every `200`/`201` callback sets `Set-Cookie: zhantila_session=<uuid>; ...; HttpOnly`. (By contrast, `302` responses on `/login` and `/register` **do** document the `Location` header accurately.) |

### 2. `GET /api/v1/users/me` and `GET /api/v1/users/{id}` `ref_code` requiredness

- Runtime `toGetOneUserResponse` **always includes the key `ref_code`** (value `string | null`).
- OpenAPI types `ref_code` as `{"type": ["string", "null"]}` (correct nullability), but omits `"ref_code"` from the object's `required` array (so `ref_code` is optional in OpenAPI). Same for list items inside `GET /api/v1/users` `data.data` (an array — each item's OpenAPI `properties` includes `ref_code`, but its `required` array omits it). Runtime is stricter than OpenAPI here (never breaks a valid runtime response, only affects client types treating `ref_code` as optional).

### 3. Undocumented authorization & lifecycle nuances

These are not schema contradictions, but OpenAPI's `sessionCookie` security + generic `403`/`404` responses give no hint of them:

- **Self-lookup via `GET /api/v1/users/{id}` requires `user.read_one`:** passing your own ID does not switch to `user.read_self`. Non-admin callers get `403` and should call `/api/v1/users/me`. OpenAPI has a single `GET /{id}` operation with no self vs admin distinction documented in schema.
- **`GET /api/v1/users/:id` with `getDeletedUsers=true` returns soft-deleted users without `deleted_at` in `data`** and with `userRoleIds: []` (role rows hard-deleted). Clients cannot see from the response body that the user is deleted.
- **Role changes return `404` `UserRoleAssignmentNotFoundError` for multiple unrelated conditions:** target user doesn't exist, target has no role row, `oldRoleName` doesn't match target's current role name, or `getUserRole` misses. Only nonexistent `oldRoleName`/`newRoleName` strings (not matching any `platform_roles.name`) return `RoleNotFoundError` messages (`"The platform role \"<name>\" was not found."`).
- **`PATCH /users/{id}/role` uses camelCase `oldRoleName`/`newRoleName`** (matches OpenAPI request schema — **verified consistent**).
- **`PATCH /users/me` OpenAPI `anyOf` wrapper:** OpenAPI body is an `anyOf` of two variants (one requiring `display_name`, one requiring `location_id`), matching Zod's at-least-one-field refine. OpenAPI properties (`display_name` minLength 1 maxLength 255, `location_id` UUID non-null) match Zod. **No request schema discrepancy.**
- **`DELETE /users/{id}` bypasses role hierarchy:** OpenAPI lists `403`/`404` generically; an `admin` with `user.delete` can delete another `admin` or a `superadmin` (role weights are not checked on delete), and `404` for a nonexistent user is `UserRoleAssignmentNotFoundError` (`"The user role assignment was not found."`), not `"No Zhantila account..."`.
- **`GET /api/v1/users` query defaults:** OpenAPI correctly documents `page` default `1`, `limit` default `10`, `order` default `"desc"`, `getDeletedUsers` default `false`, and `search` maxLength `100` with no `minLength`. **Matches Zod.**
