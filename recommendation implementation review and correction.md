# Zhantila — Recommendation Domain Structure

## 1. Overview

The Recommendation domain integrates Zhantila with Recombee.

Its responsibility is to synchronize users and listings with Recombee, record user interactions, retrieve recommendations, and manage recommendation buffering.

Unlike conventional domains, Recommendation does not expose HTTP endpoints.

**Important architectural decisions:**

- Recommendation has no HTTP routes.
- Since it has no HTTP endpoints, it does not implement its own HTTP authentication or authorization middleware.
- Recommendation retrieval is performed only when another service calls it.
- Within the current project scope, the **Listings domain is the only domain that calls Recommendation**.
- The Recommendation domain is responsible for its own internal operations and communication with Recombee.

## 2. Expected Folder Structure

```text
recommendation/
│
├── item/
│   ├── create.ts
│   ├── set.ts
│   └── remove.ts
│
├── user/
│   ├── create.ts
│   ├── set.ts
│   └── remove.ts
│
├── interaction/
│   ├── view/
│   │   └── create.ts
│   │
│   ├── like/
│   │   ├── create.ts
│   │   ├── update.ts
│   │   └── remove.ts
│   │
│   ├── wishlist/
│   │   ├── create.ts
│   │   └── remove.ts
│   │
│   ├── rating/
│   │   └── create.ts
│   │
│   └── purchase/
│       └── create.ts
│
├── recommendation/
│   ├── getRecommendation.ts
│   └── recommendationBuffer.ts
│
└── types/
    ├── item.types.ts
    ├── user.types.ts
    ├── interaction.types.ts
    └── recommendation.types.ts
```

The structure above represents the expected organization. Developers may use a different structure if they provide a clear and reasonable architectural explanation for why it is better.

---

# 3. Item

Items represent Zhantila listings inside Recombee.

The `item` folder contains operations for synchronizing listing information with Recombee.

### create.ts

Creates a new item inside Recombee.

**Required information:**

- `id`

The ID must correspond to the Zhantila listing ID.

### set.ts

Sets or updates the properties of an existing item.

All listing properties must be supported, but they must be optional in the input type.

This allows updating only the properties that have changed without requiring the entire listing information every time.

### remove.ts

Removes an item from Recombee using its ID.

This operation should be used when the corresponding listing needs to be permanently removed from the recommendation system.

---

# 4. User

Users represent Zhantila users inside Recombee.

The `user` folder contains operations for synchronizing user information with Recombee.

### create.ts

Creates a new user inside Recombee.

**Required information:**

- `id`

The ID must correspond to the Zhantila user ID.

### set.ts

Sets or updates user properties inside Recombee.

All user properties must be supported, but they must be optional in the input type.

This allows individual user properties to be updated without requiring all user information.

### remove.ts

Removes a user from Recombee using their ID.

---

# 5. Interaction

Interactions represent activities users perform on listings.

They provide Recombee with information about user behavior so that it can understand user interests and improve recommendations.

The `interaction` folder is divided according to interaction type.

Unless otherwise specified, interaction inputs require:

- `user_id`
- `listing_id`

### View

**create.ts**

Records that a user viewed a listing.

### Like

**create.ts**

Creates a like interaction between a user and a listing.

**remove.ts**

Removes the user's like interaction.

### Wishlist

**create.ts**

Records that a user added a listing to their wishlist.

**remove.ts**

Removes the user's wishlist interaction.

### Rating

**create.ts**

Records a numerical rating submitted by a user.

Required information:

- `user_id`
- `listing_id`
- `rating`

The rating is separate from the binary like interaction.

### Purchase

**create.ts**

Records a purchase interaction after a completed purchase.

Required information:

- `user_id`
- `listing_id`

Additional purchase information can be included where supported by the interaction contract.

---

# 6. Recommendation

This folder handles recommendation retrieval and recommendation buffering.

### getRecommendation.ts

Retrieves personalized listing recommendations from Recombee.

It is responsible for requesting recommendations using the required user context and recommendation configuration.

This operation may support:

- Filtering.
- Boosting.
- Recommendation count.
- Search functionality where required.
- Recommendation pagination through Recombee's recommendation identifier.

Recommendation retrieval is not an HTTP endpoint. It is an internal operation called by another service.

**Current scope:** Only the Listings domain calls this operation.

### recommendationBuffer.ts

Manages the recommendation buffer using Redis.

Its responsibilities include:

- Maintaining ordered recommendation listing IDs.
- Providing buffered IDs when requested.
- Requesting additional recommendations when the buffer needs replenishment.
- Maintaining the necessary recommendation pagination information.
- Managing `recommId`.
- Providing `forgetRecommendation`, which removes or invalidates the relevant cached recommendation state.

The buffer stores recommendation IDs and related pagination state, not the complete listing records.

The actual listing information is retrieved through the Listings domain.

---

# 7. Types

All Recommendation-related types must be defined inside the `types` folder.

Do not scatter Recommendation contracts throughout the implementation.

### item.types.ts

Defines the contracts for item creation and property updates.

**Item creation:**

Only `id` is required.

**Item Set:**

| Property                   | Type        |
| -------------------------- | ----------- |
| id                         | string      |
| display_name               | string      |
| description                | string      |
| tags                       | string[]    |
| listing_type               | string      |
| is_reseller_program_active | boolean     |
| is_available               | boolean     |
| shop_id                    | string      |
| category_id                | string      |
| published_at               | Date / null |
| pricing_model              | string      |
| price_rate                 | number      |
| unit_price                 | number      |
| stock_quantity             | number      |
| bulk_only                  | boolean     |
| min_order_quantity         | number      |
| country                    | string      |
| state                      | string      |
| city                       | string      |
| latitude                   | number      |
| longitude                  | number      |

All item properties must be optional in the property-setting input type.

### user.types.ts

Defines the contracts for user creation and property updates.

**User creation:**

Only `id` is required.

**User set:**

| Property  | Type   |
| --------- | ------ |
| id        | string |
| country   | string |
| state     | string |
| city      | string |
| latitude  | number |
| longitude | number |

All user properties must be optional in the property-setting input type.

### interaction.types.ts

Defines the contracts for all interaction operations.

The common interaction information is:

| Property   | Type   |
| ---------- | ------ |
| user_id    | string |
| listing_id | string |

The rating interaction additionally requires:

| Property | Type   |
| -------- | ------ |
| rating   | number |

Other interaction-specific properties should be defined here when required by their respective operations.

### recommendation.types.ts

Defines the contracts used by recommendation retrieval and buffering.

This includes the input and output structures needed for:

- Recommendation requests.
- Recommendation results.
- Ordered listing IDs.
- Recommendation identifiers (`recommId`).
- Buffer-related information.

---

# 8. Important Implementation Requirements

1. Item and User creation must require only their respective IDs.
2. Item and User property-setting operations must support optional properties.
3. Interaction operations must use the correct user and listing identifiers.
4. Rating must remain a numerical rating and must not be confused with a like.
5. Recommendation retrieval must only happen when another service requests it.
6. The Listings domain is the only Recommendation consumer within the current scope.
7. Recommendation must not introduce unnecessary HTTP routes, controllers, or authentication middleware.
8. Redis buffering must manage recommendation IDs and pagination state.
9. All Recommendation contracts must be maintained inside the `types` folder.
10. Any alternative folder structure must be supported by a clear architectural explanation.

## Final Principle

Keep the Recommendation domain focused on communicating with Recombee, recording interactions, retrieving recommendations, and managing recommendation state.

Do not introduce unnecessary architectural complexity or duplicate responsibilities that already belong to the Listings domain or other parts of Zhantila.
