# Zhantila Backend

The Zhantila backend is the server-side application for the Zhantila marketplace. It is organized as a modular monolith: business capabilities are separated into domains, while shared technical capabilities are provided through cross-cutting and infrastructure modules.

This README describes the current structure and implementation status of the codebase. It also records known gaps, planned changes, and areas that still require technical research. Status descriptions are intentional: a module may exist in the codebase without being fully implemented or integrated.

## Project structure

The project is broadly organized into the following areas:

- **Cross-cutting** — shared application concerns used across multiple parts of the backend, including authentication, authorization, error handling, logging, settings, and validation.
- **Infrastructure** — integrations and technical components that connect the application to external systems and supporting services.
- **Domains** — business capabilities such as categories, listings, shops, orders, and recommendations.

---

## Cross-cutting

Cross-cutting concerns are technical responsibilities that are relevant to multiple domains rather than belonging to one particular business domain. They provide common behavior and conventions so that each domain does not need to implement the same technical concern independently.

The cross-cutting area currently includes authentication, authorization, and centralized error handling.

### Authentication

Authentication in this module is responsible for **cookie-based, session-based authentication**.

After a user has authenticated through the application's registration or login flow, the backend can use the session information carried by the authentication cookie to identify the authenticated user on subsequent requests. The authentication mechanism validates the session associated with the request and makes the authenticated identity available to the rest of the application.

**Important scope boundary:**

- User registration does not happen in this module.
- User login does not happen in this module.
- Session creation, storage, expiration, revocation, and other session-management responsibilities are not the purpose of this module.
- This module is concerned with authenticating requests using the session cookie, not managing the lifecycle of sessions.

In short, this is the request-authentication layer for cookie-based sessions.

### Authorization

Authorization determines whether an authenticated user is allowed to perform a particular operation.

Zhantila uses **role-based access control (RBAC)**. Under this approach, permissions represent allowed actions, roles group permissions, and users are assigned roles. When a protected operation is requested, the authorization layer checks whether the user's assigned role or roles provide the permission required for that operation.

Authentication and authorization have separate responsibilities:

- Authentication establishes who is making the request.
- Authorization determines whether that identity has permission to perform the requested action.

The authorization mechanism is intended to enforce platform-level permissions. It should not be confused with authentication or with business-rule checks that belong inside domain services.

### Error handling

The error-handling module provides centralized handling of errors raised while processing HTTP requests.

Instead of requiring every route or controller to independently format and send error responses, errors are passed to a common error-handling mechanism. This creates a consistent response structure and provides one place to handle known application errors, validation errors, and unexpected failures.

Centralized error handling also helps keep controllers focused on coordinating requests rather than duplicating response-formatting logic. It should avoid exposing internal implementation details or sensitive information to clients when an unexpected error occurs.

---

### Logging

The logging area contains shared capabilities for recording information about application activity. It is part of the cross-cutting area because logging concerns can apply across multiple domains, while remaining separate from each domain's business logic.

#### Application-logging

Application logging records technical events that help developers and operators understand how the application is behaving. Examples include application startup information, request-related information, operational events, warnings, and errors.

Its purpose is troubleshooting, monitoring, and understanding application execution. It is **not currently integrated with the business domains** as a domain-level logging facility. Domain operations should not be assumed to write business activity records through this module.

#### Audit-trail

An audit trail is intended to record significant actions and changes so that there is a historical record of who performed an action, what was affected, and when it happened.

Audit-trail functionality is distinct from ordinary application logging. Application logs primarily help diagnose technical behavior, whereas audit records are intended to provide a trace of relevant actions for accountability and review.

The audit-trail module is **not currently integrated with any of the domains**. Domain operations therefore should not be assumed to generate audit records at this stage.

---

### Settings

The settings area represents configuration preferences maintained by the platform or by individual users. Settings are currently grouped under cross-cutting because they may provide shared configuration capabilities. However, their classification as a cross-cutting concern is not yet fully settled.

#### Platform-settings

Platform settings represent configuration values that apply across Zhantila as a platform. They are intended to allow platform-wide behavior or configuration to be managed in a central place rather than being scattered throughout domain implementations.

Platform-settings functionality is **not currently integrated with the domains**.

#### User-setting

User settings represent preferences or configuration values associated with an individual user. They are intended to store user-specific choices that can influence the user's experience of the application.

User-setting functionality is **not currently integrated with the domains**.

---

### Validator

The validator module provides schema-based validation using **Zod**.

Zod schemas define the expected structure, data types, and constraints of incoming data. The validator uses those schemas to check data before it is passed into the relevant application logic. Invalid data can therefore be rejected at the validation boundary rather than being allowed to flow into domain operations in an unexpected shape.

The validator is a shared technical capability. It validates against the Zod schemas supplied to it; it does not replace domain-level business rules. For example, checking that a field has the correct type and format is schema validation, while checking whether an operation is allowed under the current business state is a domain responsibility.

---

## Infrastructure

The infrastructure area contains technical components that support the application and its communication with external systems or supporting services. These components provide capabilities that domains can use without each domain needing to implement its own low-level integration.

Some infrastructure components are already in use, while others are planned or not yet implemented. Their presence in the project structure does not necessarily mean that the corresponding external integration is complete.

### File-upload

The file-upload component is intended to provide a shared mechanism for uploading and storing files using **Amazon S3-compatible object storage**.

It is expected to handle the technical file-storage interaction so that domains can request file uploads without directly implementing storage-provider operations themselves. The Listing domain is expected to use this capability for listing-related media, including images.

**Current status:** File upload is not implemented yet. The S3-based integration and the domain-facing upload workflow still need to be implemented.

### OpenAPI

The OpenAPI component contains or supports the API contract definition using the **OpenAPI 3.0 specification**. The contract describes the backend's HTTP API, including its operations, request and response structures, and other API-facing details.

An OpenAPI contract helps make the API explicit and supports documentation and communication between backend and frontend developers.

It is not yet clear whether OpenAPI belongs under the Infrastructure area from an architectural perspective. For now, it remains in this location in the project structure.

### Postgres-Sequelize

This component represents the application's PostgreSQL persistence integration through Sequelize.

PostgreSQL is the relational database system used to persist application data. Sequelize provides the Object-Relational Mapping (ORM) layer through which the application defines models and performs database operations using TypeScript/JavaScript rather than writing raw SQL for every operation.

The component is responsible for the application's Sequelize-related database setup and persistence support. Domain repositories and other data-access components use this persistence layer to interact with the database.

#### Migration

Migrations describe controlled changes to the database schema over time. They allow database structure changes—such as creating or modifying tables, columns, indexes, and constraints—to be applied in a tracked and repeatable way.

Migrations are important for keeping development databases aligned as the application evolves. They also provide a way to apply schema changes in a known order instead of relying on undocumented manual database modifications.

Some seed-data implementations are currently performed inside migrations. This means that certain required records are inserted as part of applying a schema migration, rather than being handled exclusively by separate seeding scripts. This should be considered when reviewing or changing migrations, because some migrations do more than alter the schema.

#### Seeding

Seeding is the process of inserting predefined or initial data into the database. Seed data can provide records needed for local development or for the application to start with a known baseline.

Seeding is conceptually different from schema migration: migrations change the database structure, while seeding populates data. In this project, however, some seeding implementations are performed inside migrations, so the two responsibilities are not completely separated.

#### Model

Models define the application's representation of database entities through Sequelize. They describe the attributes and database-related structure used by the ORM when reading and writing records.

Models provide the persistence mapping; they do not, by themselves, define all business behavior. Business rules and workflows should remain in the appropriate domain services, while repositories use models to perform data-access operations.

#### Connection.ts

`Connection.ts` is responsible for establishing the application's connection to the PostgreSQL database through Sequelize.

It connects the backend application to the external PostgreSQL database system and provides the configured database connection that the persistence layer uses. It is therefore the connection point between the application's Sequelize infrastructure and the PostgreSQL system.

### Redis-client

The Redis client provides the application's connection to Redis and a shared way for application components to use it.

Redis is an in-memory data store that can support use cases such as caching and temporary or rapidly accessed data. The client is intended to be reused by the domains that need Redis rather than having each domain create and configure its own independent connection.

The following domains are expected to use Redis:

- Listing
- Recommendation
- Category
- Shop
- User
- Authentication

The exact Redis keys, data structures, expiration policies, and domain-specific behavior belong to the relevant domain implementations.

### Recombee

Recombee is an external recommendation service intended to support personalized listing recommendations in Zhantila.

The Recommendation domain is expected to communicate with Recombee to send relevant user interactions and listing information, and to request ranked recommendations. Recombee is intended to provide recommendation ranking; it does not replace Zhantila's database as the source of truth for listings or other business records.

**Current status:** The Recombee infrastructure integration is currently being implemented. It still needs to be completed and connected to the Recommendation domain.

### Geoapify

Geoapify is an external location and geocoding service intended to support location-related functionality.

The planned integration will allow Zhantila to use Geoapify rather than depending on an internally maintained location database for the relevant location lookup and resolution workflows. The Location domain is expected to use this integration and expose application-level location operations without making the rest of the application depend directly on Geoapify-specific response structures.

**Current status:** The Geoapify integration is not implemented yet.

### Chapa

Chapa is the payment service being considered for Zhantila's payment integration. It is expected to support payment-related workflows once the Order domain is implemented.

The integration will need to be designed around the application's order and payment lifecycle, including the handling of payment outcomes and the relationship between payment confirmation and order state. The exact integration behavior still requires research and design. The Chapa integration is also relevant to the Reseller domain. Reseller-related commission, payment, and potential payout workflows may depend on the capabilities and limitations of the Chapa integration. These workflows require further research before the relationship and implementation responsibilities can be finalized.

**Current status:** Chapa is not implemented yet. It is expected to be implemented when the Order domain is implemented, after the payment integration has been researched and its requirements are understood.

### Keycloak

Keycloak is the external identity and access-management system used by Zhantila for user registration and login.

It handles the identity-provider side of authentication through OpenID Connect (OIDC). Zhantila uses Keycloak to authenticate users, while the backend maintains its own application-user records and business-related information.

The authentication flow involves communication between the backend and Keycloak. After successful authentication, Zhantila associates the authenticated Keycloak identity with the corresponding local user and establishes the application's session-based authentication context.

**Current status:** Keycloak is already being used for registration and login. However, it does not currently have a dedicated infrastructure module in the project.

A dedicated Keycloak infrastructure component is absolutely necessary. It should encapsulate the communication with Keycloak and expose application-facing operations so that other parts of the backend do not need to depend directly on Keycloak-specific implementation details.

---

## Domains

Domains represent the business capabilities of Zhantila. Each domain is responsible for a particular area of the marketplace and should contain the business rules and workflows associated with that area.

The domain descriptions below distinguish between what is currently implemented, what is incomplete, and what is planned.

**Testing status:** Super/integration testing across the application and its domain interactions has not been implemented yet. Unit-level or domain-level tests, where present, should not be interpreted as evidence that full application integration testing is complete.

### Category

The Category domain manages categories used to organize marketplace listings.

It is responsible for category-related operations and the rules governing the different kinds of categories, including public, private, and shop-associated categories. It provides the category capability that other parts of the marketplace can use when organizing or retrieving listings.

**Current status:** The Category domain's implementation is complete apart from its API contract. The OpenAPI/API contract still needs to be added or completed.

### Listing

The Listing domain is the central marketplace domain for the content that users publish and discover. It is intended to support three listing types:

- **Product** — a physical or otherwise purchasable item offered through the marketplace. Products can have wholesale offerings or wholesale price tiers in addition to their ordinary selling information.
- **Service** — a service offered by a shop or provider.
- **Skill** — a skill or professional capability offered by a user or provider.

These are different types of listings, but they belong to the same broader listing capability.

The Listing domain is also expected to support listing-related interactions and content, including:

- **Like** — allowing users to express that they like a listing.
- **Share** — allowing users to share a listing with others.
- **Wishlist** — allowing users to save a listing for later.
- **View** — recording that a user viewed a listing.
- **Comment** — allowing users to discuss a listing.
- **Image** — supporting images associated with a listing.
- **Review** — allowing users to submit reviews for a listing.

Some of these interactions are also relevant to recommendation personalization. Like, wishlist, view, and review events are expected to be used for interaction with Recombee through the Recommendation domain. The Listing domain remains responsible for its own business records and interaction workflows; Recombee is an external recommendation system, not the source of truth for those records.

**Current status:** The Listing domain is not implemented yet.

### Location-request

The Location-request domain represents the older location-request approach.

**Current status:** This domain is obsolete. It is expected to be removed after Geoapify is integrated with the Location domain and the replacement location workflow has been verified.

### Location

The Location domain is responsible for location-related operations used by the application.

Its implementation is expected to change significantly. The current direction is to use **Geoapify** for location lookup and resolution instead of relying on an internally maintained location database. The domain should provide an application-facing interface so that other parts of Zhantila can use location functionality without depending directly on the external provider's API.

**Current status:** The domain has an API contract, but its implementation and design are expected to change significantly as the Geoapify integration replaces the current internal-database approach.

### User

The User domain manages application-user records and user-related business information within Zhantila.

It is responsible for the application-side user profile and the user workflows that belong to the marketplace. Authentication itself is handled through Keycloak and the cross-cutting authentication mechanism.

**Current status:** The domain is implemented apart from the following incomplete or pending areas:

- Creating a user's default shop after user registration.
- Handling or integrating the user's location as required by the user workflow.
- Creating roles and assigning the relevant permissions as part of the intended role/permission setup.

The domain also has planned changes to its responsibilities and administrative access:

- Remove admin-driven user creation.
- Remove user profile modification by administrators.
- Remove user deletion by administrators.

Administrators should not be allowed to create, modify, or delete user accounts through these operations.

### Shop

The Shop domain manages shops within Zhantila and the shop-related operations required by the marketplace.

It is responsible for shop-related business operations and provides the capabilities required by other parts of the marketplace to interact with shops.

**Current status:** The domain is implemented apart from the following incomplete or pending areas:

- Follow-count functionality.
- Shop location functionality.

The Shop domain also has an API contract.

### Order

The Order domain is intended to manage the marketplace order lifecycle, including the business operations associated with placing and processing orders.

It will need to integrate with the payment workflow. Chapa is the current payment integration under consideration, but its requirements and integration behavior need further research before the Order implementation is finalized.

**Current status:** The Order domain is not implemented yet. Payment integration research, particularly around Chapa, is still required.

### Logistics

The Logistics domain is intended to cover the logistics-related capabilities needed to support the movement and delivery of products associated with marketplace transactions.

Its detailed responsibilities and workflows will need to be defined as the marketplace's logistics requirements are designed.

**Current status:** Not implemented.

### Receipt

The Receipt domain was considered as a separate capability for handling receipt-related information or records associated with payment and order workflows.

Whether this domain should exist as an independent domain is not yet decided. That decision depends on the final payment integration design, particularly how Chapa handles payment confirmation and what receipt-related information Zhantila needs to store or manage itself.

**Current status:** The need for a separate Receipt domain is still under evaluation.

### Report

The Report domain is intended to support reporting of inappropriate or problematic marketplace content and entities. The currently identified report targets are:

- **Listing reports** — reports submitted about listings.
- **Shop reports** — reports submitted about shops.

**Current status:** Not implemented.

### Reseller

The Reseller domain is intended to manage the reseller capability within Zhantila. Its final workflows and responsibilities need to account for how resellers participate in marketplace activity and how any related commissions or payments are handled.

The payment-related aspects require further research, particularly in relation to Chapa and the eventual Order/payment workflow.

**Current status:** Not implemented. Further research is required on the payment integration and the reseller payment/commission workflow.

### Recommendation

The Recommendation domain is responsible for the application's recommendation capability. It is intended to coordinate listing and user data with the external Recombee service, send relevant interaction events, and retrieve ranked recommendations for the application.

The domain should integrate recommendation behavior with Zhantila's own listing and user data while keeping business records in Zhantila's database. Recommendation ranking is an external capability provided by Recombee; the Recommendation domain is the application-side boundary responsible for that integration.

**Current status:** The domain is currently being implemented. A full implementation plan has already been completed.

### Feedback

The Feedback domain is intended to allow users to submit feedback about the Zhantila application.

This capability is particularly relevant to the web application, where users do not have the same built-in app-store review mechanism available to them. For the mobile application, users may also be able to leave reviews through the relevant app marketplace, such as the Google Play Store or Apple App Store.

**Current status:** Not implemented.

### Help-center

The Help-center domain is intended to provide users with a way to request help or reach out when they encounter a problem while using Zhantila.

It is meant to support users who need assistance, have questions, or run into issues with the application. The detailed support workflows and information structure still need to be designed.

**Current status:** Not implemented.

### Notification

The Notification domain is intended to provide a shared notification capability that other domains can call when they need to notify users.

For example, when a business operation in another domain results in an event that should be communicated to a user, that domain can use the Notification domain rather than implementing its own notification-delivery mechanism.

The initially planned notification channels are:

- **In-app notifications** — notifications made available inside the Zhantila application.
- **Email notifications** — notifications delivered through email.

**SMS notifications are out of scope for now.**

**Current status:** Not implemented.

### Auction

The Auction domain would cover auction-related marketplace functionality.

**Current status:** Not implemented and currently outside the scope of this project. It should not be treated as a committed implementation requirement unless the project scope changes.

---

## Testing and performance

### Integration testing

Super/integration testing across the application and its domains has not yet been implemented. This remains an important gap because unit tests alone cannot verify that the domains, infrastructure components, database, cache, and external integrations work correctly together.

Integration testing is expected to be completed as the application and its integrations become ready.

### Load testing

No load testing has been implemented yet.

Load testing is important for evaluating how the backend behaves under expected and elevated traffic. It can help identify performance bottlenecks, resource constraints, and weaknesses in areas such as database access, Redis usage, and external-service communication.

The plan is to implement load testing after the application and its integration testing are finished. This will allow performance tests to target a more complete and representative system rather than an implementation whose major workflows and integrations are still changing.

---

## Implementation status summary

The following is a high-level summary of the current status described in this README.

| Area / component | Current status |
|---|---|
| Cross-cutting authentication | Cookie-based session authentication; registration, login, and session management are outside its scope |
| Cross-cutting authorization | RBAC authorization |
| Cross-cutting error handling | Centralized error handling |
| Application logging | Exists as a separate capability; not integrated with domains |
| Audit trail | Not integrated with domains |
| Platform settings | Not integrated with domains |
| User settings | Not integrated with domains |
| Validator | Zod schema validation |
| File upload | Not implemented; planned S3 integration for Listing |
| OpenAPI | OpenAPI 3.0 contract support; placement under Infrastructure is provisional |
| PostgreSQL / Sequelize | Database persistence infrastructure |
| Redis client | Intended for Listing, Recommendation, Category, Shop, User, and Authentication |
| Recombee | Infrastructure integration currently being implemented |
| Keycloak | Used for registration and login; dedicated infrastructure module still needed |
| Geoapify | Not implemented |
| Chapa | Not implemented; planned alongside Order |
| Category | Implemented except for its API contract |
| Listing | Not implemented |
| Location-request | Obsolete; planned for removal after Geoapify integration |
| Location | Has a contract; expected to change significantly to use Geoapify |
| User | Implemented with the listed gaps and planned administrative-access changes |
| Shop | Implemented except for follow count and shop location; has an API contract |
| Order | Not implemented |
| Logistics | Not implemented |
| Receipt | Need for a separate domain is undecided |
| Report | Not implemented |
| Reseller | Not implemented; payment workflow needs research |
| Recommendation | Currently being implemented; implementation plan completed |
| Feedback | Not implemented |
| Help-center | Not implemented |
| Notification | Not implemented |
| Auction | Out of current project scope |
| Integration testing | Not implemented |
| Load testing | Not implemented; planned after integration testing |

---

## Notes

- A component being present in the project structure does not necessarily mean that its functionality is fully implemented or integrated.
- Planned integrations and domain responsibilities may change as requirements and technical research are completed.
- The status in this document reflects the current development understanding and should be updated as implementation progresses.
