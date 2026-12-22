# AGENTS.md

Early-stage scaffold for the Zhantila server-side API (Express 5 + TypeScript, CommonJS). The target architecture lives in `docs/arc42/`; it is **aspirational and partial** (no runtime view, level-2 only for the listing domain). The code is the source of truth for what actually exists. The previous large marketplace codebase was deleted in commit `ab20d52`; do **not** trust `AGENTS.md`/`progress.md` from commits before that commit.

## Current implementation (verified)

- `src/App.ts` creates the Express app with `express.json()`, `express.urlencoded()`, and `cookie-parser`, registers Keycloak auth routes under `/auth`, users/shops/locations/location-requests routes under `/api/v1`, the health route `GET /api/v1/public/health`, and the centralized error handler. Success responses use `{ success, message, data }`. Listing Images is an internal Listings subdomain service and is not wired as an HTTP API.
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
- Shop deletion is implemented behind `AuthMiddleware` at `DELETE /api/v1/shops/:id`. `DeleteShopsController` validates `getOneShopSchema.pick({ id: true })`, calls `DeleteShopsService.deleteShop(userId, shopId, transaction?)`, and returns `{ deleted }`. The service retrieves the shop through `GetShopsService.getOneShop`, checks `owner_id === userId` before requiring `shop.delete_self`, then soft-deletes through `DeleteShopsRepository.deleteShop` by setting `deleted_at` (returns `false` when no row is updated). Repository failures become `ShopDeletionError` (preserving cause); authorization and not-found errors propagate unchanged. Both shop update and delete services follow the same transaction-ownership rules as the users write services. Files: `response-schemas/deleteShops.schema.ts`, `repositories/deleteShops.repository.ts`, `services/deleteShops.service.ts`, `controllers/deleteShops.controller.ts`, `routes/deleteShops.route.ts`.
- Locations reads are public at `GET /api/v1/locations` and `GET /api/v1/locations/:location_id`. `GetLocationsRepository` owns the self-referencing `locations` table and uses a parameterised PostgreSQL `WITH RECURSIVE` CTE (cycle-guarded with a path array, `INNER JOIN child.parent_location_id = parent.id`) to return paginated root hierarchies or a supplied parent hierarchy; `getOneLocation` self-joins the parent and returns `parent_location: null` for roots. Searches match `name` only; optional `type`/`country_code` filters are applied to matching nodes while ancestors required by the hierarchy are retained. Pagination counts matching roots. `GetLocationsService` only delegates to the repository (wrapping unexpected failures in `LocationReadError`) and performs no authentication or RBAC. Files: `request-schemas/getLocations.schema.ts`, `response-schemas/getLocations.schema.ts`, `types/getLocations.type.ts`, `repositories/getLocations.repository.ts`, `services/getLocations.service.ts`, `controllers/getLocations.controller.ts`, `routes/getLocations.route.ts`.
- Location creation is implemented behind `AuthMiddleware` at `POST /api/v1/locations`. `CreateLocationsService` requires `location.create`, validates the country -> district -> neighborhood hierarchy (legacy `city` rows are still accepted as parents), verifies a supplied parent through `GetLocationsService.getOneLocation`, enforces matching `country_code`, generates the UUID/timestamps, and coordinates transaction ownership (external transactions are never committed or rolled back by the service). `CreateLocationsRepository` inserts through the `Locations` model and returns the `CreateLocationResponse` contract with string DECIMAL coordinates and ISO timestamps. Files: `request-schemas/createLocations.schema.ts`, `response-schemas/createLocations.schema.ts`, `types/createLocations.type.ts`, `repositories/createLocations.repository.ts`, `services/createLocations.service.ts`, `controllers/createLocations.controller.ts`, `routes/createLocations.route.ts`.
- Location updates are implemented behind `AuthMiddleware` at `PUT /api/v1/locations/:location_id`. `UpdateLocationsService` requires `location.update`, rejects self-parenting before opening a transaction, and only performs parent/existing-location lookups when hierarchy, type, or omitted country-code values require them. Parent changes verify the parent exists, reject descendants through the parent chain, enforce the country -> district -> neighborhood type rules, and compare the effective country code with the parent. Type-only changes validate against the existing parent; clearing a parent is allowed only when the effective type is `country`. `UpdateLocationsRepository` updates only supplied fields through `Locations.update(..., { returning: true })`, supports explicit nullable clears for parent/coordinates, and returns null when no row is updated. Repository failures become `LocationUpdateError` (preserving cause); authorization, hierarchy, mismatch, and not-found errors propagate unchanged. Files: `request-schemas/updateLocations.schema.ts`, `response-schemas/updateLocations.schema.ts`, `types/updateLocations.type.ts`, `repositories/updateLocations.repository.ts`, `services/updateLocations.service.ts`, `controllers/updateLocations.controller.ts`, `routes/updateLocations.route.ts`.
- Location deletion is implemented behind `AuthMiddleware` at `DELETE /api/v1/locations/:location_id`. `DeleteLocationsService` requires `location.delete` before opening a transaction, calls `DeleteLocationsRepository.deleteLocation`, hard-deletes through `Locations.destroy`, and returns the repository boolean unchanged (`false` when no row is deleted) while still committing a successful internal transaction. Repository failures become `LocationDeletionError` (preserving cause); application errors propagate unchanged. Both location update and delete follow the same transaction-ownership rules as the other write services. Files: `response-schemas/deleteLocations.schema.ts`, `repositories/deleteLocations.repository.ts`, `services/deleteLocations.service.ts`, `controllers/deleteLocations.controller.ts`, `routes/deleteLocations.route.ts`.
- Listing Images is an internal subdomain under `src/domains/listings/listing-images/` and has no controllers, routes, HTTP endpoints, or OpenAPI operations. `ListingImagesService` is the public entry point and composes focused services: `UploadListingImagesService` (`uploadListingImages`), `GetListingImagesService` (`getOneListingImage`, `getAllListingImages`, `getListingImagesByIds`), `DeleteListingImagesService` (`deleteListingImage`), and `ExistsListingImageService` (`existsListingImage`). Upload accepts at most five actual Multer files per request (a listing may hold more across requests), verifies content through `verifyImageFiles`, streams disk files through `ObjectStorage`, stores only `object_key` and `display_order` in `listing_images`, and appends or inserts transactionally at an explicit display order by shifting existing rows. Read methods return API-facing `image_url` values from `ObjectStorage.getPublicUrl(object_key)`; `getOneListingImage` uses `display_order ASC, id ASC`, bulk reads use a single query, and empty results return `[]`. Delete verifies the record and object key, checks storage existence, deletes the object first, then deletes metadata and compacts display orders in one transaction. `existsListingImage` checks PostgreSQL (`id` + `object_key`) and object storage independently and throws `ListingImageStorageMismatchError` for either one-sided result while propagating genuine storage failures. All implementation, tests, types, errors, response schemas, and subdomain index files live under `src/domains/listings/listing-images/`: `response-schemas/listingImages.schema.ts`, `types/listingImages.type.ts`, `errors/listing.errors.ts`, `repositories/uploadListingImages.repository.ts`, `repositories/getListingImages.repository.ts`, `repositories/deleteListingImages.repository.ts`, `repositories/existsListingImages.repository.ts`, `services/listingImages.service.ts`, `services/uploadListingImages.service.ts`, `services/getListingImages.service.ts`, `services/deleteListingImages.service.ts`, `services/existsListingImage.service.ts`, `services/listingImage.mapper.ts`, and their `index.ts` files. Unit tests live under `tests/unit/services/` and `tests/unit/repositories/`.
- Repository error-handling boundary: `UserRepositoryImpl` (`getRoleId`, `getUserRole`, `getUserPlatformRoleId`) and `UserUpdateRepository` (`updateUser`, `updateUserRole`) return `null` when a record is missing and let database errors propagate; services interpret null results and throw application errors (`UserNotFoundError`, `RoleNotFoundError`, `UserRoleAssignmentNotFoundError`). Repositories never throw application/business errors.
- The system supports **exactly one platform role assignment per user** (one `platform_user_roles` row per user). Multi-role support is deferred and is not claimed by the hierarchy implementation.
- Persistence models live in `src/Infrastructure/postgres-sequelize/models/` (not in the domain). All 28 migrated tables have `sequelize-typescript` decorator models: `Locations`, `Users`, `LocationRequests`, `PlatformRoles`, `PlatformPermissions`, `PlatformUserRoles`, `PlatformRolePermissions`, `Shops`, `ShopFollows`, `ShopLocations`, `PlatformSettings`, `UserSettings`, `AuditLogs`, `Categories`, `Listings`, `Services`, `Skills`, `Products`, `ProductWholesaleTiers`, `ListingImages`, `ListingLocations`, `ListingViews`, `ListingComments`, `ListingLikes`, `ListingWishlists`, `ListingCommentLikes`, `ListingReviews`, and `ListingShares`. Each model defines an attributes interface, a creation-attributes interface built with Sequelize `Optional`, uses `Model<Attributes, CreationAttributes>`, implements its attributes interface, uses `declare` for Sequelize-managed properties, and defines `@ForeignKey`/`@BelongsTo`/`@HasMany` associations. All models are registered in `Connection.ts`; `PlatformRoles` includes the `weight` field.
- Redis is injected into `AuthRepository` and `CreateUserRepository`; Sequelize is injected into `CreateUserRepository`, `CreateUserService` (for transaction orchestration), and `AuthService` indirectly through `CreateUserRepository`. Transactions are passed explicitly to repository create/role operations.
- OpenAPI documentation now covers every existing route inline: users auth (Keycloak register/login/callback) plus read/update/delete, shops creation/read/update/delete, shop-follows, locations reads plus creation/update/deletion, location-requests, and the app-level `GET /api/v1/public/health` and diagnostic `GET /api/v1/public/auth/test`. Each operation embeds its own request/response contract; the generated document has no endpoint `$ref`s or component schemas (20 paths / 32 operations). The shops domain implements creation, read, update, and delete flows, the locations domain implements public reads plus authenticated creation, update, and deletion, and the listings domain currently implements only the internal Listing Images service; no listing CRUD, order, receipt, logistics, or other business domain implementation exists. Settings, shop-location, and audit-log tables have persistence models only; their domain services/controllers are not implemented.
- The central OpenAPI platform lives in `src/Infrastructure/openapi/`: `Document.ts` owns the 3.1 document config, shared inline error/success response helpers, the `inlineAtLeastOneFieldSchema` helper, and cookie security scheme; `Register.ts` exports one shared `OpenAPIRegistry` and an idempotent registration function that aggregates domain `openapi/Index.ts` files plus app-level `paths/Health.ts` and `paths/Auth-test.ts`; `Generate.ts` writes `docs/openapi3.x.json` through a temporary file and atomic rename. `App.ts` serves the generated file at `/api-docs` and disables the route with a warning when the file is missing or invalid. Generation is manual only; no build/dev/startup generation occurs.
- Still not implemented: global RBAC enforcement middleware, audit-logging runtime, settings runtime, Recombee recommendations, Resend email, and Cloudflare Images. The centralized error handler/application-error type, HTTP logging, Keycloak auth flow, session cookie helper, authentication middleware, reusable Zod validation middleware, users read/update/delete flows, shop creation, shop reads, shop updates, shop deletions, location reads, location creation, location updates, location deletions, all 28 persistence models, and the centralized OpenAPI platform are implemented.
- Jest is configured (`jest.config.js`) with isolated unit tests under both `src/.../tests/unit/` and root `tests/unit/` for auth, create-user, get-users, update-users, delete-users, role-hierarchy, shop creation, shop reads, shop updates, shop deletions, location reads, location creation, location updates, location deletions, listing image repository/service behavior (upload validation and ordering, reads, deletion/compaction, storage mismatches, and cleanup), image-content verification, and repository layers. Database integration tests live in `src/Infrastructure/postgres-sequelize/tests/database/` and validate the listings schema, migration rollback, model registration/associations, defaults, constraints, and foreign-key behavior against `DB_TEST_NAME`; the suite is skipped when `DB_TEST_NAME` is unset, and `TestDatabase.ts` provides `ensureTestDatabase`, `runTestMigrations`, and `createTestSequelize` helpers. `npm test` runs Jest; `npm run build` remains the typecheck gate.

## Persistence (implemented)

- Migrations live in `src/Infrastructure/postgres-sequelize/migrations/`. The first four migrations are applied in the dev database (`SequelizeMeta`); the locations schema-alignment migration and the listings schema migration must be applied with `npm run db:migrate` before running against an existing database.
- `20261105000000-create-initial-schema.js` creates 13 tables: `locations`, `users`, `location_requests`, `platform_roles`, `platform_permissions`, `platform_user_roles`, `platform_role_permissions`, `shops`, `shop_follows`, `shop_locations`, `platform_settings`, `user_settings`, and `audit_logs`.
- `20261105010000-correct-shops-user-settings-audit-logs.js` changes `shops.owner_id` to `ON DELETE CASCADE`, adds `user_settings_key_unique` on `user_settings.key`, and changes `audit_logs.actor_user_id` to `ON UPDATE CASCADE / ON DELETE SET NULL`.
- `20261105020000-soft-delete-users-and-user-settings-key.js` adds `users.deleted_at` (nullable `TIMESTAMPTZ`, default `NULL`) as a soft-deletion timestamp and removes the standalone `user_settings_key_unique` constraint on `user_settings.key`; the composite uniqueness constraint is preserved.
- `20261109000000-add-weight-to-platform-roles.js` adds `platform_roles.weight` as a non-null `INTEGER`, assigns the seeded role weights before enforcing `NOT NULL`, and removes the column on rollback.
- `20261116000000-align-locations-schema.js` adds `locations.created_at`/`updated_at`, a `locations_country_code_type` index, and keeps the location-type check (`country`, `city`, `district`, `neighborhood`; `city` is retained for legacy seeded rows).
- `20261201000000-create-listings-schema.js` creates 15 listings-domain tables in dependency order: `categories`, `listings`, `services`, `skills`, `products`, `product_wholesale_tiers`, `listing_images`, `listing_locations`, `listing_views`, `listing_comments`, `listing_likes`, `listing_wishlists`, `listing_comment_likes`, `listing_reviews`, and `listing_shares`; rollback drops them in reverse order. It adds check constraints (listing type/status, category public/private shape, pricing model, price/rating ranges, product quantities, image ordering), unique combinations (likes, wishlists, reviews, comment likes, listing-location, wholesale tier), partial indexes on active rows, and foreign-key policies (`listings.shop_id` `RESTRICT`, `listings.category_id` `SET NULL`, review/comment-like cascades, comment-like user `RESTRICT`, parent-comment `SET NULL`, view user `SET NULL`).
- `20261202000000-adjust-listings-foreign-keys-and-comment-timestamp.js` changes `product_wholesale_tiers.product_listing_id` → `products.listing_id`, `listing_comments.listing_id`, `listing_likes.listing_id`, and `listing_wishlists.listing_id` to `ON DELETE CASCADE` (keeping `ON UPDATE CASCADE`), and adds `listing_comments.updated_at` as a non-null `TIMESTAMPTZ` defaulting to `now()`. Rollback restores the prior `RESTRICT` delete actions and removes `updated_at`.
- `20261202010000-restrict-listing-locations-location-deletion.js` restores `listing_locations.location_id` → `locations.id` to `ON DELETE RESTRICT` (keeping `ON UPDATE CASCADE`); rollback returns it to `ON DELETE CASCADE`. `listing_locations.listing_id` remains `ON DELETE CASCADE`.
- `20261202020000-rename-listing-images-image-url-to-object-key.js` renames `listing_images.image_url` to `object_key` (`VARCHAR(255)`, not null) with `renameColumn`, preserving existing values, the primary key, the `listing_images_listing_id_display_order` index, and the `listing_id` foreign key. It also normalizes an unreleased object-storage variant by dropping `content_type`, `size_bytes`, their check constraint, and the object-key unique index. Rollback renames `object_key` back to `image_url`. The rename does not convert stored public URLs into object keys; such data requires a separate backfill.
- Every table created by the migrations now has a matching model under `src/Infrastructure/postgres-sequelize/models/`. Models reflect the final schema after all nine migrations (`users.deleted_at`, `platform_roles.weight`, locations timestamps, the listings schema plus its FK/timestamp adjustments, listing-location restriction, and the `listing_images` object-key rename, cascade actions on `shops.owner_id` and `audit_logs.actor_user_id`, and `user_settings`'s composite-only uniqueness).
- Schema highlights: PostgreSQL `gen_random_uuid()` defaults; `UNIQUE NULLS NOT DISTINCT` on `locations(name, type, parent_location_id)`; `LOWER(email)` index; partial index on active shops; check constraints for shop status (`unverified|verified|partner`), location type, location-request type/status; unique join constraints for platform RBAC, shop follows, and shop locations. Composite unique indexes for the join tables and `user_settings` are also declared on the models; the `locations` `UNIQUE NULLS NOT DISTINCT` constraint cannot be represented by Sequelize 6 model indexes and remains migration-only.
- **User settings uniqueness:** `user_settings.key` is **not** independently unique. Uniqueness is enforced by the composite `UNIQUE (key, user_id)` constraint `user_settings_key_user_id_key` (equivalent to one row per `(user_id, key)` pair), so different users may store the same preference key.
- No tables exist yet for orders, receipts, logistics, reports, feedbacks, notifications, help center, or resellers — even though seeded permissions reference those domains. The listings tables exist with an internal Listing Images service; listing CRUD, category management, and the other listings-domain behaviors are not implemented.
- Seeders live in `src/Infrastructure/postgres-sequelize/seeding/` with shared seed data in `seeding/data/`. RBAC seeders use `data/rbac.js`, `data/role-weights.js`, plus four idempotent seeders: 4 platform roles (`customer`, `moderator`, `admin`, `superadmin`) with weights 1–4, 113 permissions, 362 role-permission links, and a role-weight mapping seeder that updates existing roles without creating duplicates. `shop.create` is assigned only to `admin` and `superadmin`; `shop.read_self`, `shop.read_one`, `shop.update_self`, and `shop.delete_self` are assigned to every role. `location.create` and `location.update` are assigned to `admin`/`superadmin`; `location.delete` is assigned to `superadmin` only. `user.create` and `listing_review.delete_self_shop` are intentionally seeded but unassigned.
- Location seeders use `data/location.js` plus `20261105020001-seed-locations.js`: 6 locations (Ethiopia/Addis Ababa/Bole and Kenya/Nairobi/Westlands). Countries are inserted before cities and cities before districts, and rollback deletes districts before cities before countries to respect the self-referencing foreign key. After `20261116000000-align-locations-schema.js`, `locations` has `created_at`/`updated_at`; legacy seed data uses `city` while the create API accepts `country`, `district`, and `neighborhood`.
- Platform-settings seeders use `data/platform-settings.js` plus `20261105020002-seed-platform-settings.js`: `reseller.program_enabled` with JSONB value `{"enabled": true}`, the exact description, and `updated_by_user_id = NULL`. JSONB values are serialized with `JSON.stringify` before insertion, and rollback deletes by key.
- RBAC is **platform-scope only**; there are no shop-role tables. `_self_shop` permissions express ownership scoping, not shop-level RBAC. Arc42 §7.1 mentions platform **and shop** scope; the agreed design is platform-scope only, so treat that sentence as stale/contradictory.
- Migrations and seeders run `up`/`down` inside transactions. Seeders use `ON CONFLICT DO NOTHING` (`ignoreDuplicates: true`), but Sequelize CLI seeder storage is the default `none`, so reruns re-execute every seeder.

## Arc42 target vs current gaps

- Target domains: Users, Shops, Listings, Orders, Receipts, Logistics, Recommendation, Reports, Feedbacks, Notifications, Help Center, Resellers. Implemented: Users (Keycloak login, public registration, and read/update/delete flows), Shops (creation, read, update, and delete flows), and Listings (internal Listing Images service only), plus persistence models for locations, settings, follows, audit logs, and the full listings domain; other domain services/controllers are empty scaffolding.
- Target per-domain layers: API (routes, request schemas, controllers, response schemas) → service → data access (repositories; persistence models now under `src/Infrastructure/postgres-sequelize/models/`), plus authentication middleware. Current code has the users auth, read, update, and delete flows, shop creation, reads, updates, and deletions, the internal Listing Images services/repository, all 28 persistence models, migrations, and seeders; most other domain layers are still scaffolds.
- Target cross-cutting concerns: Keycloak authentication, platform RBAC plus resource-ownership checks in the service layer, Zod validation middleware, centralized error handling, structured logging/audit logging, and platform/user settings. Current implementation has Keycloak login/registration, platform permission loading for sessions, data-driven role-hierarchy checks, structured HTTP logging, a reusable Zod validation middleware, a minimal centralized error handler, and shared file-upload/object-storage infrastructure; global RBAC enforcement, general resource-ownership checks, and settings runtime behavior are not implemented.
- Target external systems: PostgreSQL, Redis, Keycloak, Recombee, Resend, Cloudflare Images, and object storage. Current repo defines Postgres, Redis, and SeaweedFS containers and an S3-compatible object-storage adapter configured through `S3_*` environment variables; there are no app clients or env configuration for Recombee, Resend, or Cloudflare.
- Target business behavior not implemented: default unverified-shop creation during registration, shop verification, full listing/category management (only the internal Listing Images service exists), engagement, checkout, reseller commissions, moderation, notifications, help center, and dynamic settings. Public registration itself is implemented.
- Data model notes: shop statuses match arc42; `users.keycloak_subject` and `users.ref_code` exist for Keycloak identity and reseller attribution. Soft-deletion columns exist for `shops` (`deleted_at`, `is_closed`) and `users` (`deleted_at`, a nullable soft-deletion timestamp); shop reads exclude soft-deleted shops by default and `getOneShop` can opt in with `getDeletedShops`; shop deletion sets `deleted_at` rather than physically deleting the row. `listing_images` stores provider-independent `object_key` and `display_order`, never an absolute storage URL. `platform_roles.weight` drives role hierarchy. The system supports exactly one platform role assignment per user; multi-role support is deferred.
- Arc42 documentation is incomplete: no runtime view, level-2 view only for the listing domain, two ADRs, and a short risks list.

## Commands

- `npm run dev` — `ts-node-dev --respawn --transpile-only src/Server.ts`.
- `npm test` — Jest unit tests (isolated; no database/Redis required). `npm run build` — `tsc`; this is the typecheck gate (no lint script).
- `npm start` — `node dist/Server.js`; run `npm run build` first.
- `npm run openapi:generate` — writes `docs/openapi3.x.json`; must be run manually after OpenAPI changes. Swagger UI reads the committed file at `/api-docs`.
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

## File Upload and Object Storage

### Why Multer and the AWS SDK are both used

- **Multer** handles the HTTP transport concern: it parses `multipart/form-data`, enforces the initial file count/size/MIME limits, and writes incoming files to a temporary disk directory.
- **The AWS SDK** handles only the storage-provider concern inside the infrastructure adapter. It is used to talk to SeaweedFS (or any S3-compatible service) with `PutObject`, `HeadObject`, and `DeleteObject`.
- They are intentionally separate. Multer never uploads to storage, and the S3 adapter never parses HTTP requests. Domain code uses neither directly.

### Module responsibilities

- `src/Infrastructure/file-upload/` is the shared HTTP-upload boundary:
  - `FileUploadConfig.ts` owns the limits, accepted MIME types, and configurable temporary directory.
  - `FileUploadMiddleware.ts` owns the single shared Multer instance, disk storage, filename generation, the initial MIME filter, Multer error normalization, and `handleUploadErrors()`.
  - `ImageContentValidator.ts` performs file-content verification with the maintained `image-size` package and returns verified content type, extension, dimensions, and byte size.
  - `TempFileCleanup.ts` provides best-effort removal of temporary files.
- `src/Infrastructure/object-storage/ObjectStorage.ts` owns the provider-independent contract: `upload()`, `delete()`, `exists()`, and `getPublicUrl()`.
- `ObjectStorageConfig.ts` reads `S3_*` environment variables and validates required values at startup.
- `S3Client.ts` constructs the AWS SDK client.
- `S3ObjectStorage.ts` implements `ObjectStorage` for any S3-compatible provider. This is the only place that imports AWS SDK commands.
- Domains depend on the `ObjectStorage` interface, never on `S3ObjectStorage`, the AWS SDK, or SeaweedFS.

### Complete upload lifecycle

1. The route authenticates the request, validates route parameters, and then runs the shared Multer middleware.
2. Multer receives the `multipart/form-data` body and writes each file to the temporary directory.
3. The controller reads `req.files` and passes them to the domain service.
4. The future Listings service authorizes the operation and verifies that the listing exists; Listing Images is an internal subdomain and performs neither check.
5. The service verifies actual file content and confirms it matches the declared MIME type.
6. The service generates a unique object key under the listing type prefix, for example `products/{listingId}/{imageId}.webp`.
7. The service streams each disk file through `ObjectStorage.upload()` using `createReadStream`, never loading the full image into memory.
8. The service persists only `object_key` and `display_order` in `listing_images`, inside a database transaction.
9. The service returns public URLs generated by `ObjectStorage.getPublicUrl()` in the standard response envelope.
10. Temporary files are removed in a `finally` block on success and on every failure path.

Object storage is not part of the PostgreSQL transaction. The implementation therefore uses compensation: if a later upload fails, earlier uploaded keys are deleted; if metadata persistence fails, uploaded keys are deleted and the transaction is rolled back; replacement uploads new objects before deleting old ones.

### Current disk-storage configuration and limits

- Temporary directory: `FILE_UPLOAD_TEMP_DIR`, or `os.tmpdir()/zhantila-uploads` when unset.
- Maximum size per image: **5 MB**.
- Maximum files per request: **10**.
- Accepted declared MIME types: `image/jpeg`, `image/png`, `image/webp`.
- Multer writes with a random UUID filename and a safe extension derived from the declared MIME type.
- Multer's MIME filter is only an initial check because clients can spoof `Content-Type`. `ImageContentValidator` reads the file header with `image-size`, verifies the detected type is JPEG/PNG/WebP, and requires the detected type to match the declared MIME type.
- This is header-level validation, not a full image decode. It does not prove the image is safe against every malicious payload or decompression bomb. If stronger guarantees are required, add a full decoder such as `sharp` in the infrastructure layer rather than weakening the current boundary.

### Current SeaweedFS development configuration

- `docker-compose.yml` defines a `seaweedfs` service using `chrislusf/seaweedfs:4.55` with S3 and filer ports exposed locally.
- The application uses the S3-compatible API configured through `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`, and optional `S3_PUBLIC_BASE_URL`.
- The development bucket is `zhantila-listings` (value comes from the environment, not source code).
- The client uses path-style addressing (`forcePathStyle: true`), which is required by SeaweedFS-style deployments.
- Never commit real credentials. `.env` is gitignored; documentation and tests must refer to variable names only.

### How future domains use the upload middleware

- Reuse the existing shared instance: `handleUploadErrors(upload.array("<field>", FILE_UPLOAD_CONFIG.maxFiles))`.
- Validate route parameters before the upload middleware so invalid requests do not write temporary files.
- Pass `req.files` to a domain service; do not upload or persist from the controller.
- Always clean temporary files in a `finally` block.
- Do not create a second Multer instance or a domain-specific upload configuration unless a documented technical requirement cannot be met by extending the shared configuration.
- Extend `FileUploadConfig` and `ImageContentValidator` for new shared limits or file kinds instead of duplicating logic per domain.

### Domain dependency rule

Domain services accept an injected `ObjectStorage` instance. They must not import `@aws-sdk/*`, `S3ObjectStorage`, SeaweedFS-specific modules, or Cloudflare-specific modules. Provider-specific behavior belongs in `src/Infrastructure/object-storage/`.

### Why PostgreSQL stores object keys, not provider URLs

- Object keys are provider-independent identifiers. A bucket, CDN domain, region, or provider can change without rewriting rows.
- Absolute URLs may expire, may be environment-specific, and may not be appropriate for private documents.
- `listing_images` stores `object_key` and `display_order`. Public URLs are derived at response time with `getPublicUrl(key)`.
- Temporary local paths from Multer are never persisted.

### How public URLs are generated

`S3ObjectStorage.getPublicUrl(key)` uses `S3_PUBLIC_BASE_URL` when configured, otherwise `${S3_ENDPOINT}/${S3_BUCKET}`. It strips trailing slashes from the base URL and URL-encodes each key segment while preserving `/`. Domains return this value in API responses but never store it as the permanent identifier.

### Private storage and signed URLs

The current contract only exposes public URLs because listing images are public. When private documents are introduced:

- Add an explicit signed-URL method to the `ObjectStorage` contract, for example `getSignedUrl(key, expiresInSeconds)`.
- Implement it in the S3 adapter using `@aws-sdk/s3-request-presigner`; keep the signing logic entirely in infrastructure.
- Keep storing only the object key. Do not persist signed URLs.
- Enforce authorization in the domain service before issuing a signed URL.
- Do not expose a public URL for private objects.

### Temporary-file cleanup and object-storage failure considerations

- Temporary files are removed in `finally`, including permission failures, invalid content, upload failures, and database failures.
- If one upload in a batch fails, previously uploaded objects in that batch are deleted; the API does not report success.
- If metadata persistence fails, uploaded objects are deleted and the database transaction is rolled back.
- Replacement uploads new objects first. Old metadata is swapped in a transaction and old objects are deleted only after the new metadata has been persisted. A failure preserves the old images.
- Deleting an image removes the object before committing the metadata deletion, so a storage failure rolls back the metadata. A commit failure after object deletion can leave metadata pointing at a missing object; this is the unavoidable non-atomic boundary between PostgreSQL and object storage.
- Best-effort cleanup failures can leave orphaned objects. A future reconciliation job can list bucket objects and remove keys with no `listing_images` row. Upload requests must still never be reported as successful when an upload or metadata write failed.
- When an externally supplied transaction is used, the service does not commit or roll back it. Object operations happen before the caller commits, so the caller must treat storage compensation as non-transactional.

### Switching storage providers through configuration

- Implement the existing `ObjectStorage` contract in a new infrastructure adapter.
- Wire the new adapter once in `App.ts`; domain services keep receiving the same interface.
- Keep provider credentials and endpoints in environment configuration.
- No domain code, request schema, response schema, or database row needs to change when the provider changes.

### Rules for future development

- Future domains **must** reuse the existing upload middleware.
- Future domains **must** reuse the existing `ObjectStorage` abstraction.
- Never create a separate Multer configuration for each domain unless there is a justified technical requirement.
- Never import AWS SDK commands into domain code.
- Never make domain services depend directly on SeaweedFS or Cloudflare.
- Provider-specific functionality belongs in the Infrastructure layer.
- New storage providers should implement the existing `ObjectStorage` contract.
- New upload requirements should extend shared infrastructure thoughtfully rather than duplicating it.
- PostgreSQL stores object keys and metadata, never temporary paths or permanent provider URLs.
- File-content verification must not be replaced by MIME filtering alone.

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