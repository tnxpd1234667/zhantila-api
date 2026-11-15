# AGENTS.md

Early-stage scaffold for the Zhantila server-side API (Express 5 + TypeScript, CommonJS). The target architecture lives in `docs/arc42/`; it is **aspirational and partial** (no runtime view, level-2 only for the listing domain). The code is the source of truth for what actually exists. The previous large marketplace codebase was deleted in commit `ab20d52`; do **not** trust `AGENTS.md`/`progress.md` from commits before that commit.

## Current implementation (verified)

- `src/App.ts` creates the Express app with `express.json()`, `express.urlencoded()`, and `cookie-parser`, registers Keycloak auth routes under `/auth`, authenticated user-read routes under `/api/v1/users`, the health route `GET /api/v1/public/health`, and the centralized error handler. Success responses use `{ success, message, data }`.
- `src/Server.ts` loads `dotenv/config`, connects PostgreSQL and Redis, listens on `PORT` (default 5000), and exits on a listen error.
- The users domain now implements Keycloak login and public registration:
  - `GET /auth/keycloak/login` starts a login transaction.
  - `GET /auth/keycloak/register` starts a registration transaction.
  - `GET /auth/keycloak/callback` consumes the stored transaction (including its `login`/`register` intent), validates the Keycloak ID token, and either logs in an existing user or creates one.
  - Registration creates a Zhantila UUID, a unique 10-character `ref_code`, assigns the seeded `customer` platform role, loads effective platform permissions, and stores an opaque Redis session (`session:<uuid>`; TTL from `SESSION_TTL_SECONDS`, default 7 days).
  - Login never creates users or assigns roles; a missing Zhantila user is rejected and directed to registration.
  - The auth controller sets the session id in the HttpOnly `zhantila_session` cookie (`src/Infrastructure/http/Cookie.ts`); it is not returned in the response body.
- Users-domain files: `repositories/createUser.repository.ts`, `services/createUser.service.ts`, `services/auth.service.ts`, `controllers/auth.controller.ts`, `routes/auth.route.ts`, `errors/user.errors.ts`, and Keycloak identity/transaction types under `identity-provider/keycloak/`. Sequelize models are no longer in this domain.
- The users read flow is implemented under `/api/v1/users` behind `AuthMiddleware`: `GET /me` (self profile, `user.read_self`), `GET /:id` (one user, `user.read_one`), and `GET /` (paginated search/filter, sorted by creation date, `user.read_all`). It uses `GetUsersRepository` (Sequelize), `GetUsersService` (authorization through `GetPermissionService`), `GetUsersController`, Zod schemas under `request-schemas/getUsers.schema.ts`, response types under `response-schemas/getUsers.schema.ts`, and the reusable `validate` middleware in `src/cross-cutting/Validator/validator.ts` (`req.validated`). Deleted users are excluded by default and included when `getDeletedUsers=true`. Read responses include the user's `userRoleIds` (IDs from `platform_user_roles`, distinct from `platform_roles` IDs).
- The users update flow is implemented behind `AuthMiddleware`: `PATCH /me` updates only the authenticated user's profile (`user.update_self`) and `PATCH /:id/role` changes a target user's platform role (`user.role_change`). Role changes use the data-driven `platform_roles.weight` hierarchy through `GetPermissionRepository.getRoleHierarchy` and `GetPermissionService.checkRoleHierarchy`, so an actor cannot assign a role equal to or higher than their own or modify a user whose role is equal to or higher. `UpdateUsersService` orchestrates authorization, existence checks, and transactions through `UserUpdateRepository`.
- The users delete flow is implemented behind `AuthMiddleware`: `DELETE /api/v1/users/me` (self, `user.delete_self`) and `DELETE /api/v1/users/:id` (`user.delete`, UUID param validation reusing `getOneUserSchema` picked to `{ id }`). `DeleteUserService` validates the target id (400 `INVALID_USER_ID` when deleting another user without one), checks permission before the transaction, resolves the target's platform role via `UserRepository.getUserPlatformRoleId` (null → `UserRoleAssignmentNotFoundError`), then soft-deletes the user (`users.deleted_at`) and hard-deletes the single `platform_user_roles` assignment in one Sequelize transaction through `DeleteUserRepository` (both methods return booleans from affected row counts; failures throw `UserDeletionError`/`UserRoleDeletionError`). Files: `repositories/deleteUser.repository.ts`, `services/deleteUser.service.ts`, `controllers/deleteUser.controller.ts`, `routes/deleteUser.route.ts`, `response-schemas/deleteUser.schema.ts`.
- The user service write methods accept an optional externally supplied transaction. `CreateUserService.createUser`, `UpdateUsersService.updateUser`, `UpdateUsersService.updateUserRole`, and `DeleteUserService.deleteUser` use an external transaction exactly as supplied without creating/committing/rolling it back; when no transaction is supplied, each creates and owns its transaction, committing on success and rolling back on failure. User service writes still preserve their existing authorization, retry, error, and return behavior.
- Shop creation is implemented behind `AuthMiddleware` at `POST /api/v1/shops`. `CreateShopsController` validates through `createShopSchema`, calls `CreateShopsService.createShop(userId, payload, transaction?, isSelf=false)` with `isSelf=false`, validates the response through `createShopResponse`, and returns 201 in the standard envelope. `CreateShopsService` checks `shop.create` via `GetPermissionService`, enforces `owner_id === userId` for self creation, verifies the user through `GetUsersService.getOneUser`, and calls `CreateShopsRepository.createShop` with transaction ownership rules. Repository failures become `ShopCreationError` (preserving cause); missing users and permission failures propagate existing user-domain application errors. The shops domain has no direct Users repository/model access. Files: `request-schemas/createShop.schema.ts`, `response-schemas/createShops.schema.ts`, `types/createShop.type.ts`, `errors/shop.errors.ts`, `repositories/createShops.repository.ts`, `services/createShops.service.ts`, `controllers/createShops.controller.ts`, `routes/createShops.route.ts`.
- Shop reads are implemented at `GET /api/v1/shops` (public) and `GET /api/v1/shops/:id` (authenticated). `GetAllShops` takes required `limit`/`page` plus optional `order`, `owner_id`, `status`, and `is_closed`, excludes soft-deleted shops, and returns a plain array of shop responses with no permission checks. `GetOneShop` accepts `getDeletedShops` (default `false`), verifies the requesting user through `GetUsersService.getOneUser`, returns `ShopNotFoundError` when missing, computes `isSelf` by comparing the authenticated user to `owner_id`, and requires `shop.read_self` for owners or `shop.read_one` otherwise. Repository database failures become `ShopReadError` (preserving cause). Files: `request-schemas/getShops.schema.ts`, `response-schemas/getShops.schema.ts`, `types/getShops.type.ts`, `repositories/getShops.repository.ts`, `services/getShops.service.ts`, `controllers/getShops.controller.ts`, `routes/getShops.route.ts`.
- Shop updates are implemented behind `AuthMiddleware` at `PATCH /api/v1/shops/:id`. `UpdateShopsController` reads the authenticated user, the validated `{ id }` route parameter, and the `updateShopSchema` body, then calls `UpdateShopsService.updateShop(userId, shopId, payload, transaction?)` and returns the updated shop in the standard envelope. The service retrieves the shop through `GetShopsService.getOneShop`; it requires `shop.status_change` when `status` is present and requires ownership plus `shop.update_self` when `display_name`, `description`, or `is_closed` is present (combined payloads trigger both paths). Updates go through `UpdateShopsRepository.updateShop` using `Shops.update(..., { returning: true })`. Repository failures become `ShopUpdateError` (preserving cause); authorization and not-found errors propagate unchanged. Files: `request-schemas/updateShops.schema.ts`, `response-schemas/updateShops.schema.ts`, `types/updateShop.type.ts`, `repositories/updateShops.repository.ts`, `services/updateShops.service.ts`, `controllers/updateShop.controller.ts`, `routes/updateShops.route.ts`.
- Shop deletion is implemented behind `AuthMiddleware` at `DELETE /api/v1/shops/:id`. `DeleteShopsController` validates `getOneShopSchema.pick({ id: true })`, calls `DeleteShopsService.deleteShop(userId, shopId, transaction?)`, and returns `{ deleted }`. The service retrieves the shop through `GetShopsService.getOneShop`, checks `owner_id === userId` before requiring `shop.delete_self`, then soft-deletes through `DeleteShopsRepository.deleteShop` by setting `deleted_at` (returns `false` when no row is updated). Repository failures become `ShopDeletionError` (preserving cause); authorization and not-found errors propagate unchanged. Both shop update and delete services follow the same transaction-ownership rules as the users write services. Files: `response-schemas/deleteShops.schema.ts`, `repositories/deleteShops.repository.ts`, `services/deleteShops.service.ts`, `controllers/deleteShops.controller.ts`, `routes/deleteShops.router.ts`.
- Repository error-handling boundary: `UserRepositoryImpl` (`getRoleId`, `getUserRole`, `getUserPlatformRoleId`) and `UserUpdateRepository` (`updateUser`, `updateUserRole`) return `null` when a record is missing and let database errors propagate; services interpret null results and throw application errors (`UserNotFoundError`, `RoleNotFoundError`, `UserRoleAssignmentNotFoundError`). Repositories never throw application/business errors.
- The system supports **exactly one platform role assignment per user** (one `platform_user_roles` row per user). Multi-role support is deferred and is not claimed by the hierarchy implementation.
- Persistence models live in `src/Infrastructure/postgres-sequelize/models/` (not in the domain). All 13 migrated tables have `sequelize-typescript` decorator models: `Locations`, `Users`, `LocationRequests`, `PlatformRoles`, `PlatformPermissions`, `PlatformUserRoles`, `PlatformRolePermissions`, `Shops`, `ShopFollows`, `ShopLocations`, `PlatformSettings`, `UserSettings`, and `AuditLogs`. Each model defines an attributes interface, a creation-attributes interface built with Sequelize `Optional`, uses `Model<Attributes, CreationAttributes>`, implements its attributes interface, uses `declare` for Sequelize-managed properties, and defines `@ForeignKey`/`@BelongsTo`/`@HasMany` associations. All models are registered in `Connection.ts`; `PlatformRoles` now includes the `weight` field.
- Redis is injected into `AuthRepository` and `CreateUserRepository`; Sequelize is injected into `CreateUserRepository`, `CreateUserService` (for transaction orchestration), and `AuthService` indirectly through `CreateUserRepository`. Transactions are passed explicitly to repository create/role operations.
- `src/domains/users/openapi/` still contains only empty placeholder files. The shops domain implements creation, read, update, and delete flows; no listing, order, receipt, logistics, or other business domain exists. Location, settings, follow/location, and audit-log tables have persistence models only; their domain services/controllers are not implemented.
- These tracked/known placeholders are still empty: everything under `src/Infrastructure/openapi/` and `src/domains/users/openapi/` (including `paths/`). Other domain/cross-cutting directories exist but are empty scaffolding.
- Still not implemented: global RBAC enforcement middleware, OpenAPI generation/serving, audit-logging runtime, settings runtime, Recombee recommendations, Resend email, and Cloudflare Images. The centralized error handler/application-error type, HTTP logging, Keycloak auth flow, session cookie helper, authentication middleware, reusable Zod validation middleware, users read/update/delete flows, shop creation, shop reads, shop updates, shop deletions, and all 13 persistence models are implemented.
- Jest is configured (`jest.config.js`) with isolated unit tests under both `src/.../tests/unit/` and root `tests/unit/` for auth, create-user, get-users, update-users, delete-users, role-hierarchy, shop creation, shop reads, shop updates, shop deletions, and repository layers. `npm test` runs Jest; `npm run build` remains the typecheck gate.

## Persistence (implemented)

- Migrations live in `src/Infrastructure/postgres-sequelize/migrations/`. All four migrations are applied in the dev database (`SequelizeMeta`).
- `20261105000000-create-initial-schema.js` creates 13 tables: `locations`, `users`, `location_requests`, `platform_roles`, `platform_permissions`, `platform_user_roles`, `platform_role_permissions`, `shops`, `shop_follows`, `shop_locations`, `platform_settings`, `user_settings`, and `audit_logs`.
- `20261105010000-correct-shops-user-settings-audit-logs.js` changes `shops.owner_id` to `ON DELETE CASCADE`, adds `user_settings_key_unique` on `user_settings.key`, and changes `audit_logs.actor_user_id` to `ON UPDATE CASCADE / ON DELETE SET NULL`.
- `20261105020000-soft-delete-users-and-user-settings-key.js` adds `users.deleted_at` (nullable `TIMESTAMPTZ`, default `NULL`) as a soft-deletion timestamp and removes the standalone `user_settings_key_unique` constraint on `user_settings.key`; the composite uniqueness constraint is preserved.
- `20261109000000-add-weight-to-platform-roles.js` adds `platform_roles.weight` as a non-null `INTEGER`, assigns the seeded role weights before enforcing `NOT NULL`, and removes the column on rollback.
- Every table created by the migrations now has a matching model under `src/Infrastructure/postgres-sequelize/models/`. Models reflect the final schema after all four migrations (`users.deleted_at`, `platform_roles.weight`, cascade actions on `shops.owner_id` and `audit_logs.actor_user_id`, and `user_settings`'s composite-only uniqueness).
- Schema highlights: PostgreSQL `gen_random_uuid()` defaults; `UNIQUE NULLS NOT DISTINCT` on `locations(name, type, parent_location_id)`; `LOWER(email)` index; partial index on active shops; check constraints for shop status (`unverified|verified|partner`), location type, location-request type/status; unique join constraints for platform RBAC, shop follows, and shop locations. Composite unique indexes for the join tables and `user_settings` are also declared on the models; the `locations` `UNIQUE NULLS NOT DISTINCT` constraint cannot be represented by Sequelize 6 model indexes and remains migration-only.
- **User settings uniqueness:** `user_settings.key` is **not** independently unique. Uniqueness is enforced by the composite `UNIQUE (key, user_id)` constraint `user_settings_key_user_id_key` (equivalent to one row per `(user_id, key)` pair), so different users may store the same preference key.
- No tables exist yet for categories, listings, listing comments/reviews, orders, receipts, logistics, reports, feedbacks, notifications, help center, or resellers — even though seeded permissions reference those domains.
- Seeders live in `src/Infrastructure/postgres-sequelize/seeding/` with shared seed data in `seeding/data/`. RBAC seeders use `data/rbac.js`, `data/role-weights.js`, plus four idempotent seeders: 4 platform roles (`customer`, `moderator`, `admin`, `superadmin`) with weights 1–4, 110 permissions, 357 role-permission links, and a role-weight mapping seeder that updates existing roles without creating duplicates. `shop.create` is assigned only to `admin` and `superadmin`; `shop.read_self`, `shop.read_one`, `shop.update_self`, and `shop.delete_self` are assigned to every role. `user.create` and `listing_review.delete_self_shop` are intentionally seeded but unassigned.
- Location seeders use `data/location.js` plus `20261105020001-seed-locations.js`: 6 locations (Ethiopia/Addis Ababa/Bole and Kenya/Nairobi/Westlands). Countries are inserted before cities and cities before districts, and rollback deletes districts before cities before countries to respect the self-referencing foreign key. The `locations` table has no timestamp columns.
- Platform-settings seeders use `data/platform-settings.js` plus `20261105020002-seed-platform-settings.js`: `reseller.program_enabled` with JSONB value `{"enabled": true}`, the exact description, and `updated_by_user_id = NULL`. JSONB values are serialized with `JSON.stringify` before insertion, and rollback deletes by key.
- RBAC is **platform-scope only**; there are no shop-role tables. `_self_shop` permissions express ownership scoping, not shop-level RBAC. Arc42 §7.1 mentions platform **and shop** scope; the agreed design is platform-scope only, so treat that sentence as stale/contradictory.
- Migrations and seeders run `up`/`down` inside transactions. Seeders use `ON CONFLICT DO NOTHING` (`ignoreDuplicates: true`), but Sequelize CLI seeder storage is the default `none`, so reruns re-execute every seeder.

## Arc42 target vs current gaps

- Target domains: Users, Shops, Listings, Orders, Receipts, Logistics, Recommendation, Reports, Feedbacks, Notifications, Help Center, Resellers. Implemented: Users (Keycloak login, public registration, and read/update/delete flows) and Shops (creation, read, update, and delete flows) plus persistence models for locations, settings, follows, and audit logs; other domain services/controllers are empty scaffolding.
- Target per-domain layers: API (routes, request schemas, controllers, response schemas) → service → data access (repositories; persistence models now under `src/Infrastructure/postgres-sequelize/models/`), plus authentication middleware. Current code has the users auth, read, update, and delete flows, shop creation, reads, updates, and deletions, their repositories/services, all 13 persistence models, migrations, and seeders; most other domain layers are still scaffolds.
- Target cross-cutting concerns: Keycloak authentication, platform RBAC plus resource-ownership checks in the service layer, Zod validation middleware, centralized error handling, structured logging/audit logging, and platform/user settings. Current implementation has Keycloak login/registration, platform permission loading for sessions, data-driven role-hierarchy checks, structured HTTP logging, a reusable Zod validation middleware, and a minimal centralized error handler; global RBAC enforcement, resource-ownership checks, and settings runtime behavior are not implemented.
- Target external systems: PostgreSQL, Redis, Keycloak, Recombee, Resend, Cloudflare Images. Current repo defines only Postgres and Redis containers; there are no app clients or env configuration for Keycloak, Recombee, Resend, or Cloudflare.
- Target business behavior not implemented: default unverified-shop creation during registration, shop verification, listing/category management, engagement, checkout, reseller commissions, moderation, notifications, help center, and dynamic settings. Public registration itself is implemented.
- Data model notes: shop statuses match arc42; `users.keycloak_subject` and `users.ref_code` exist for Keycloak identity and reseller attribution. Soft-deletion columns exist for `shops` (`deleted_at`, `is_closed`) and `users` (`deleted_at`, a nullable soft-deletion timestamp); shop reads exclude soft-deleted shops by default and `getOneShop` can opt in with `getDeletedShops`; shop deletion sets `deleted_at` rather than physically deleting the row. `platform_roles.weight` drives role hierarchy. The system supports exactly one platform role assignment per user; multi-role support is deferred.
- Arc42 documentation is incomplete: no runtime view, level-2 view only for the listing domain, two ADRs, and a short risks list.

## Commands

- `npm run dev` — `ts-node-dev --respawn --transpile-only src/Server.ts`.
- `npm test` — Jest unit tests (isolated; no database/Redis required). `npm run build` — `tsc`; this is the typecheck gate (no lint script).
- `npm start` — `node dist/Server.js`; run `npm run build` first.
- `docker compose up -d` — starts Postgres 17 + Redis 7 from `docker-compose.yml` (reads env vars from `.env`).
- `npm run db:migrate` / `db:migrate:undo` / `db:migrate:undo:all` / `db:migrate:status` / `db:migrate:create` — Sequelize CLI wrappers; config comes from `.sequelizerc` + `config/config.js`. Requires Postgres running.
- `npm run seed` / `seed:undo` / `seed:undo:all` / `seed:generate` — seed wrappers. The `npx sequelize-cli db:seed:all` / `db:seed:undo:all` equivalents work too; see the rerun caveat above.

## Setup / environment

- `.env` and `config/` are gitignored but required. `.env` must define `PORT`, `BASE_URL`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_TEST_NAME`, and `REDIS_URL`; `config/config.js` uses `DB_*` for development/production and `DB_TEST_NAME` for test.
- `.sequelizerc` points config/migrations/seeders/models at `config/config.js` and `src/Infrastructure/postgres-sequelize/{migrations,seeding,models}`. `seeding/data/` is a shared data module, not a seeder.
- The initial migration uses PostgreSQL-specific DDL (`gen_random_uuid()`, `UNIQUE NULLS NOT DISTINCT`, expression/partial indexes), so it targets PostgreSQL 15+ (dev uses 17).
- Docker Compose maps Postgres/Redis to `127.0.0.1:5432`/`6379` and persists data in named volumes `postgres_data`, `redis_data`. A local Mailpit container may exist outside this compose file; it is not defined in the repo.

## Conventions

- Root files are PascalCase (`App.ts`, `Server.ts`); the shared infrastructure root is `src/Infrastructure/` (capital I), with subdirectories such as `postgres-sequelize` and `redis-client`.
- Domain code is intended to live under `src/domains/<domain>/`, with shared infrastructure under `src/Infrastructure/`. Persistence models belong to infrastructure; repositories stay in their domains. The old `src/domains/users/models/` path is gone.
- `tsconfig.json` is strict, `rootDir: src`, `outDir: dist`, `module: node16`, decorators enabled. `dist/` is gitignored build output; do not edit it.
- Success response shape already in use: `{ success, message, data }`. Arc42 also defines an error shape `{ success, message, detail }`; the centralized error handler now returns `{ success: false, message, detail }` for `ApplicationError` and a generic 500 for unknown errors.
- Authorization belongs in the service layer; authentication belongs in route middleware. Neither is implemented. Keep RBAC platform-scope only.
- Do not add dependencies or architectural layers speculatively; this repo is still being scaffolded.

## Agent workflow

- Read the actual files before editing; many are placeholders and the arc42 docs describe future work.
- Do not treat arc42 content as implemented, and do not implement the entire target architecture in one change.
- Run `npm run build` before declaring work complete.
- Do not run destructive database commands (`db:migrate:undo*`, `seed:undo*`, table drops) without explicit instruction; the dev database is already migrated and seeded.
- Update this file when the implemented architecture changes.

  ## Authentication and Authorization Architecture

### Authentication(File path: cross-cutting/authentication)

- All routes requiring authentication MUST use the shared `AuthMiddleware`.
- The authentication middleware retrieves the session ID from the request cookie and validates the session through `SessionService`.
- Session persistence and retrieval are handled through the shared Redis `SessionRepository`.
- Successfully authenticated session data MUST be attached to `req.user`.
- Public routes MUST NOT use the authentication middleware unless authentication is explicitly optional.
- Authentication failures must return HTTP `401 Unauthorized`.

### Authorization(File path: cross-cutting/authorization)

- All authorization and permission checks MUST be performed through the shared `GetPermissionService`.
- Domain services requiring authorization MUST call `GetPermissionService` rather than implementing permission checks independently.
- Authorization MUST NOT be duplicated across controllers, routes, or individual domain services.
- Platform-level RBAC is used throughout Zhantila. Shop-scoped RBAC MUST NOT be introduced.
- Permission checks accept `userId`, `permissionName`, and an optional `sessionId`.

### Permission Caching

- User permissions are cached in Redis as part of the authenticated session.
- When a session ID is provided, `GetPermissionService` MUST check Redis first.
- If the session exists and its permission list is available, authorization MUST be determined from that list without querying PostgreSQL.
- If no cached session is available, permission lookup MUST fall back to PostgreSQL through `GetPermissionRepository`.
- A permission missing from a valid cached permission list MUST result in `false`; it MUST NOT trigger a PostgreSQL fallback.
- PostgreSQL remains the authoritative source of permission assignments.
- Do not implement independent Redis permission caching or permission-checking logic in domain services.

### Mandatory Implementation Rules

- Before implementing authentication or authorization functionality, inspect and reuse the existing middleware, services, and repositories.
- Do not create duplicate authentication middleware, permission services, or repositories.
- Do not bypass `GetPermissionService` for authorization checks.
- Do not introduce shop-specific roles or permissions.
- Preserve the existing authentication and authorization architecture unless explicitly instructed otherwise.

- ## AI Agent Execution and Reporting Guidelines

When performing multi-step implementation tasks:

1. Before executing a significant operation, briefly explain what you intend to do and why.
2. When running non-obvious shell commands, explain their purpose in plain language.
3. Distinguish between investigation, implementation, and verification.
4. When verification fails, explain what failed, what it means, and whether it indicates an actual project problem or a problem with the verification itself.
5. Do not hide important assumptions or make architectural decisions without explaining them.
6. Avoid unnecessary investigation of library internals unless it is needed to resolve a specific uncertainty.
7. Work incrementally and report meaningful milestones instead of producing long streams of unexplained commands.

Explanations should be concise and understandable to a developer who is still learning the underlying technologies.
## Mandatory Backend Architecture Rules

Before implementing, modifying, or refactoring backend code, read and follow:

-   `/docs/BACKEND_ARCHITECTURE_RULES.md`

These rules are mandatory and apply to all backend domains, layers, and tests. If an existing implementation violates these rules, do not reproduce the violation in new code.