# Zhantila Backend — Domain Layer Structure

## 1. Domain Structure

Each domain follows a standard internal layer structure:

```text
domain/
├── controller/
├── router/
├── request-schema/
├── response-schema/
├── service/
├── repository/
├── error/
├── types/
└── subdomain/
```

A domain must contain these layers unless an explicit architectural decision specifies otherwise. For example, the Recommendation domain does not follow the standard HTTP-oriented structure because it does not expose its own HTTP endpoints.

### Subdomains

A domain may contain one or more subdomains when its responsibilities need to be divided into smaller, independent areas.

Each subdomain follows the same standard layer structure as its parent domain:

```text
domain/
├── controller/
├── router/
├── request-schema/
├── response-schema/
├── service/
├── repository/
├── error/
├── types/
│
└── subdomain/
    ├── controller/
    ├── router/
    ├── request-schema/
    ├── response-schema/
    ├── service/
    ├── repository/
    ├── error/
    ├── types/
    │
    └── subdomain/
        └── ...
```

This hierarchy can continue as deeply as necessary. Every subdomain is responsible for its own functionality and follows the same architectural rules as a regular domain.

**Note:&#x20;**&#x41; domain might have more than one subdomains.

## 2. Layer Responsibilities

### Controller

Receives incoming HTTP requests, extracts the required information, calls the appropriate service, and returns the HTTP response.

### Router

Defines the HTTP endpoints and connects each endpoint to its corresponding middlewares including authentication and validation middlewares and controller.

### Request Schema

Defines the structure and format of incoming request data.

Router sends the request schema to validation middleware to validate the incoming request data.

### Response Schema

Defines the structure and format of data returned by the domain's API.

### Service

Contains the business logic and coordinates the operations required to fulfil a business request.

**Domain communication rule:**

Domains must communicate with one another exclusively through their services.

- A domain must call another domain's service when it needs functionality owned by that domain.
- A domain must never directly access another domain's repository, controller, router, schemas, or internal implementation.
- The same rule applies between a parent domain and its subdomains.
- A parent domain must call a subdomain's service to use its functionality.
- A subdomain must call its parent domain's service when it needs functionality owned by the parent.
- The same service-to-service communication rule applies between sibling subdomains.

This means that services are the only allowed entry points for communication across domain and subdomain boundaries.

### Repository

Responsible for external system operations, including creating, retrieving, updating, and deleting persisted data for external systems. It does not contain business logic.

Repository is the only layer that is allowed to communicate with the infrastructure.

For example: listing/repository -> infrastructure/postgres-sequelize/models.

&#x20;                     location/repository -> infrastructure/geoapify.

### Error

Contains domain-specific error definitions used to represent and identify errors originating from that domain.

Layers can call errors defiend in this layer to throw a specific defined layer.

currently should be used only by service and controller layers.

### Types

Contains TypeScript type definitions and interfaces used within the domain, including data structures, parameters, and internal contracts.

## 3. Important Architectural Rule

The standard layer structure provides consistency across the backend, while subdomains provide further separation of responsibilities.

Regardless of how deeply domains and subdomains are nested, the same architectural boundaries must be respected: **communication between different domains or subdomains happens exclusively through their services.**
