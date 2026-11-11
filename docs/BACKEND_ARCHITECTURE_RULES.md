# Zhantila Backend Architecture and Testing Rules

## 1. Purpose

This document establishes mandatory architectural and testing conventions for the Zhantila backend.

All new implementations, modifications, refactoring, and tests MUST follow these rules.

These rules apply across every domain, including Locations, Users, Shops, Listings, Orders, Receipts, Logistics, Recommendation, Reports, and Feedbacks.

Before implementing any task, inspect the existing architecture and follow these conventions. Do not introduce alternative architectural patterns without explicit approval.

The objective is to maintain strict separation of responsibilities, predictable layer contracts, testable business logic, and consistent behavior throughout the application.

---

# 2. Architectural Responsibilities

Zhantila follows a domain-first modular monolith architecture.

Each domain owns its business functionality and separates its implementation into appropriate layers.

The primary layers are:

1. Repository
2. Service
3. Controller

Each layer has a distinct responsibility. Responsibilities MUST NOT be transferred between layers merely for implementation convenience.

## 2.1. Repository Layer

### Responsibility

Repositories are responsible exclusively for database operations and persistence-related behavior.

They act as the boundary between application services and the database.

### Repositories MUST:

- Execute database queries and persistence operations.
- Retrieve, create, update, and delete database records.
- Construct appropriate Sequelize queries, including filters, associations, ordering, pagination, and aggregations.
- Receive and propagate transactions supplied by services.
- Return predictable and explicitly typed results.
- Return `null` or `undefined` when a requested record does not exist, according to the method's return contract.
- Return meaningful operation results, such as affected counts or updated entities.
- Allow significant database errors to propagate to the calling service.
- Preserve the original error when technical database-error translation is explicitly necessary.

### Repositories MUST NOT:

- Implement business rules.
- Perform authorization or permission checks.
- Determine whether an operation is allowed for a particular user.
- Throw application-level or business-level errors.
- Decide what a missing database record means from a business perspective.
- Perform request validation.
- Access HTTP request or response objects.
- Format API responses.
- Start, commit, or roll back transactions.
- Call other services to perform business operations.
- Silently swallow database errors.
- Convert arbitrary errors into database errors.

### Missing records

A missing record is a database result, not automatically an application error.

For example:

```ts
async getUser(userId: string): Promise<User | null> {
  return Users.findByPk(userId);
}
```

The repository returns `null` when the record does not exist.

The service determines whether that situation should produce `UserNotFoundError`, `ForbiddenError`, another application error, or a normal result.

### Update and deletion contracts

Repository methods must have explicit return contracts.

Examples include:

- Returning an updated entity.
- Returning `null` when the target entity does not exist.
- Returning an affected-row count.
- Returning a boolean when that is the explicitly established contract.

Do not arbitrarily return `true` for every successful database operation or use inconsistent return types.

---

## 2.2. Service Layer

### Responsibility

Services contain application business logic and coordinate operations across repositories and other services.

They are the primary location for business decisions and application-level error handling.

They are also the primary and the only layer domains can communicate with.

### Services MUST:

- Implement business rules and application workflows.
- Perform authorization and permission checks.
- Interpret repository results.
- Determine the appropriate application-level errors.
- Coordinate operations across repositories and other services.
- Coordinate database transactions.
- Validate business conditions that cannot be established through request-schema validation alone.
- Handle significant database errors when application-level error translation is required.
- Preserve meaningful error information and original causes when wrapping unexpected errors.
- Return predictable results to controllers or other consuming services.

### Application error handling

When a repository returns `null`, the service must determine the correct application behavior.

For example:

```ts
const user = await this.userRepository.getUser(userId);

if (!user) {
  throw new UserNotFoundError();
}
```

The repository reports the database result. The service interprets it.

Do not move application errors into repositories simply because the repository is the layer performing the database lookup.

### Authorization

All application authorization decisions MUST happen in the service layer.

Authentication middleware is responsible for establishing the authenticated user identity.

Services are responsible for deciding whether that user is allowed to perform the requested operation.

Repositories must never independently authorize operations.

### Transaction ownership

Services own transaction lifecycle.

The service initiating a transaction is responsible for:

- Creating the transaction.
- Passing the transaction to participating repositories and services.
- Committing the transaction after successful completion.
- Rolling back the transaction when an operation fails.

Repositories must never independently commit or roll back transactions.

### Transaction participation

A reusable service method may accept an optional transaction:

```ts
async getOneUser(
  userId: string,
  transaction?: Transaction,
): Promise<User | null> {
  return this.userRepository.getOneUser(userId, transaction);
}
```

Rules:

1. A service receiving an externally supplied transaction must participate in that transaction.
2. It must not commit or roll back a transaction owned by its caller.
3. It must pass the transaction to the appropriate repository operations.
4. A service must not unnecessarily create another transaction when one has already been supplied.
5. If no transaction is supplied and the method doesnt have its own transaction, the method follows its explicitly defined non-transactional behavior.
6. If no transaction is supplied but the method does have its own transaction, the method should use its own transaction.

### Avoid unnecessary database queries

Do not retrieve the same database record repeatedly without a valid reason.

If a service already retrieved a record and needs to modify it, consider passing the retrieved entity to the appropriate repository method.

However, do not sacrifice necessary database consistency, row locking, or transaction guarantees merely to avoid a second query.

Be explicit about whether a service returns a Sequelize model instance or a response DTO. Do not assume the two are interchangeable.

---

## 2.3. Controller Layer

### Responsibility

Controllers handle HTTP requests and translate application service results into HTTP responses.

Controllers must remain thin.

### Controllers MUST:

- Extract required information from request parameters, query strings, request bodies, and authenticated request context.
- Invoke the appropriate service method.
- Pass the required arguments to the service.
- Format successful HTTP responses according to the established response contract.
- Forward errors to the application's centralized error-handling mechanism.
- Use appropriate HTTP status codes.

### Controllers MUST NOT:

- Implement business rules.
- Perform authorization decisions.
- Query Sequelize models or repositories directly.
- Implement database operations.
- Manage database transactions.
- Duplicate service-level validation.
- Contain business workflows.
- Catch errors merely to reimplement centralized error handling.
- Decide whether a user is allowed to perform an operation.

Controllers can throw an error when necessary.

### HTTP authentication and authorization

Authentication middleware is applied at the route level where authentication is required.

Authorization decisions remain in services.

Controllers must not become an alternative authorization layer.

---

# 3. Validation and Error Handling Boundaries

Zhantila uses multiple validation boundaries.

Each boundary has a distinct purpose.

| Layer            | Validation responsibility                                                        |
| ---------------- | -------------------------------------------------------------------------------- |
| Route middleware | Request structure, parameters, query strings, and request-body schemas using Zod |
| Service          | Business rules, application conditions, permissions, and workflow constraints    |
| Database / ORM   | Database integrity constraints and persistence-level guarantees                  |

Do not duplicate the same validation across all layers without a specific reason.

### Error handling rules

- Repositories report database outcomes and propagate database errors.
- Services interpret database outcomes and implement application-level error handling.
- Controllers forward errors to centralized error handling.
- Middleware handles request validation and authentication concerns.

Preserve existing application error classes and established response formatting.

Expected error response:

```json
{
  "success": false,
  "message": "Error message",
  "detail": null
}
```

Expected success response:

```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": {}
}
```

Do not introduce inconsistent response structures.

---
# 4. Testing Architecture

### Test Directory Organization and Jest Configuration

1. **Domain-specific tests must live inside their respective domain.** Do not create a root-level `tests/` directory for tests belonging to a specific domain.

2. Each domain must organize its tests using this structure:

```text
src/
└── domains/
    └── shops/
        └── tests/
            └── unit/
                ├── repositories/
                └── services/
```

3. When implementing tests for a domain, place them inside that domain's existing test structure. Apply the same convention to all other domains.

4. **Jest configuration must reflect the actual project directory structure.** The existing `src` root should discover domain-specific tests. Do not add `<rootDir>/tests` or any other directory to Jest's `roots` unless that directory actually exists and is intentionally part of the project's test organization.

5. Before modifying Jest configuration, inspect the existing configuration and verify that the proposed changes are necessary. Do not modify test discovery configuration merely to accommodate tests placed in the wrong directory.

## 4.1. Unit Tests — Repositories

Location:

```text
tests/unit/repositories/
```

### Purpose

Verify repository database-operation behavior without connecting to a real PostgreSQL database.

Repository unit tests must use mocked Sequelize models and database dependencies.

### Repository tests MUST verify:

1. Correct database operation results when valid inputs are supplied.
2. Correct query construction and parameters.
3. Correct `where` conditions.
4. Correct association loading and `include` configuration.
5. Correct ordering, filtering, sorting, and pagination.
6. Correct transaction propagation.
7. Correct entity mapping and returned values.
8. `null` or `undefined` when matching records do not exist, according to the method contract.
9. Correct propagation of significant database errors.
10. Correct behavior for meaningful database-operation edge cases.

### Repository tests MUST NOT:

- Test business rules.
- Test authorization.
- Expect application-level errors such as `UserNotFoundError` or `ForbiddenError` to originate from repositories.
- Test HTTP status codes or API response formatting.
- Test service workflows.
- Connect to the real development database.
- Mock a repository method to test another repository method's implementation.

### Important

A repository test passing does not prove that the actual PostgreSQL query works against a real database.

These tests verify repository behavior and its interaction with mocked database models.

Actual database integration behavior belongs in the integration-testing layer.

Do not create excessive tests for trivial Sequelize wrappers without meaningful custom behavior.

Prioritize repository methods involving:

- Complex queries.
- Associations.
- Pagination and filtering.
- Aggregations.
- Row locking.
- Transactions.
- Non-trivial entity mapping.
- Significant database constraints.

---

## 4.2. Unit Tests — Services

Location:

```text
tests/unit/services/
```

### Purpose

Verify application business logic independently of actual databases, Redis, external services, and other infrastructure.

All external dependencies must be mocked appropriately.

### Service tests MUST verify:

1. Successful business workflows.
2. Business-rule validation.
3. Authentication-related conditions where applicable.
4. Authorization and permission decisions.
5. Role hierarchy enforcement.
6. Correct application-level errors.
7. Interpretation of missing repository results.
8. Correct handling of unexpected database errors.
9. Transaction creation, propagation, commit, and rollback where applicable.
10. Correct interactions with repositories and dependent services.
11. Operations that must not execute when an earlier condition fails.
12. Relevant edge cases and failure scenarios.

### Service tests MUST:

- Mock repository dependencies.
- Mock dependent services where appropriate.
- Mock database transactions.
- Mock Redis and external integrations when they are dependencies of the service under test.
- Verify that the correct arguments are passed to dependencies.
- Verify that transactions are propagated correctly.
- Verify that externally supplied transactions are not committed or rolled back by the participating service.
- Verify that application errors are thrown at the service layer.

### Service tests MUST NOT:

- Depend on a running PostgreSQL database.
- Depend on a running Redis instance.
- Call real external services.
- Test actual Sequelize query execution.
- Reimplement the service's business logic inside test assertions.

### Error testing

When a service interprets a missing repository result, test the resulting application error.

When a repository throws an unexpected database error, test the service's expected handling and error translation.

If the service wraps an error, verify:

- The resulting error class.
- The expected wrapper message.
- The original error cause when the implementation preserves it.

Do not merely test that an arbitrary promise rejects. Verify the meaningful outcome.

---

## 4.3. Integration Tests — Supertest

Location:

```text
tests/super/
```

### Current status

This directory is reserved for future API integration testing and is not yet implemented.

Do not treat it as an existing test suite or claim integration tests have been implemented.

### Intended purpose

Use Supertest to test the application through its HTTP interface.

These tests should verify interactions across the relevant application layers.

Future integration tests should cover:

- Route registration.
- HTTP methods and URL paths.
- Authentication middleware.
- Request validation.
- Controller behavior.
- Service integration.
- Repository/database integration.
- HTTP status codes.
- Response structures.
- Centralized error handling.
- Relevant end-to-end application workflows.

### Database requirements

Integration tests should use a dedicated test database, never the development or production database.

They should verify actual database behavior where necessary, rather than mocking every repository.

External services should be isolated or replaced with appropriate test doubles.

Do not implement this testing infrastructure as part of an unrelated unit-testing task.

---

# 5. Test Quality and Consistency Rules

All tests must be meaningful and maintainable.

### Tests MUST:

- Have descriptive names that explain the expected behavior.
- Test one meaningful scenario at a time.
- Arrange, execute, and assert clearly.
- Verify important interactions and side effects.
- Cover success and failure paths.
- Use predictable test data.
- Reset mocks between tests.
- Avoid dependency on test execution order.
- Reflect the actual implementation contract.

### Tests MUST NOT:

- Pass simply because meaningful assertions were removed.
- Assert implementation details that are irrelevant to the behavior being tested.
- Duplicate identical scenarios without justification.
- Mock the method being tested.
- Depend on real development infrastructure in unit tests.
- Test business behavior in repository tests.
- Test database query implementation in service tests.

### Test coverage principle

A test suite must cover meaningful branches and outcomes, not merely execute every line.

For example, if a service contains:

```ts
if (targetCurrentRoleId !== oldRoleId) {
  throw new UserRoleAssignmentNotFoundError();
}
```

Tests must verify both:

- Matching IDs: execution proceeds.
- Mismatching IDs: the expected application error is thrown and subsequent operations are prevented.

Testing only repository error propagation does not cover this business decision.

---

# 6. Implementation Workflow

Before implementing any task, follow this process:

1. Inspect the relevant domain and existing implementation.
2. Identify the responsibilities of each affected layer.
3. Inspect repository interfaces, service dependencies, error classes, and existing tests.
4. Identify architectural violations before modifying code.
5. Implement changes in the correct layer.
6. Update affected interfaces and return types.
7. Update repository unit tests.
8. Update service unit tests.
9. Run the relevant test suites.
10. Run TypeScript type checking and relevant linting commands.
11. Review the final changes for architectural consistency.

Do not modify unrelated domains or files without a clear dependency.

Do not silently change established API contracts or business rules.

If an existing implementation conflicts with these rules, identify the conflict and correct it within the scope of the task.

If a requirement is ambiguous or would require changing an established architectural decision, ask for clarification rather than inventing a new convention.

---

# 7. Final Non-Negotiable Principles

1. Repositories are database-operation boundaries, not business-logic boundaries.
2. Services own business rules, authorization, application errors, and transaction coordination.
3. Controllers are HTTP orchestration boundaries, not business-logic containers.
4. Repository unit tests test database-operation behavior using mocks.
5. Service unit tests test business behavior using mocked dependencies.
6. Supertest integration tests belong in `tests/super/`.
7. Unit tests must not require actual PostgreSQL or Redis connections.
8. Missing database records must be represented by predictable repository return values, not arbitrary application errors.
9. Transaction ownership must never be transferred accidentally between services.
10. Tests must enforce architectural responsibilities, not merely make the implementation appear correct.

**These rules are mandatory for all future Zhantila backend implementation and refactoring tasks.**
