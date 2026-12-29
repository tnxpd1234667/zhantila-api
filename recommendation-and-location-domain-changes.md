# Zhantila — Recommendation and Location Domain Changes

I am currently working on: **the Recommendation domain** and **the Location domain redesign**.

These changes are connected to how Zhantila handles listings, user activity, geographical information, and personalized feeds.

# Part 1: Recommendation Domain

## 1. What is Recombee?

[Recombee](https://www.recombee.com/) is an external recommendation engine. Its job is to learn from user activity and listing properties, then determine which listings are most relevant to a particular user.

Zhantila remains responsible for users, listings, orders, and business rules. Recombee does not replace our PostgreSQL database. It maintains its own representation of our users and listings for recommendation purposes.

Think of it this way:

- Zhantila owns the actual listings and users.
- Recombee maintains recommendation-related information about them.
- Zhantila sends user activity to Recombee.
- Recombee analyzes that information and returns recommended listing IDs.

## 2. Understanding the basic Recombee operations

Before discussing the domain operations, understand these three concepts:

**Create**

Creates an item or user inside Recombee.

For example, when a new listing is created in Zhantila, we create its corresponding item in Recombee using the `listing_id`.

**Set**

Sets or updates the properties of an existing item or user.

For example, a listing may have properties such as:

- Title
- Category
- Type
- Price
- Location
- Availability
- Stock

When a listing changes, we update its corresponding properties in Recombee.

**Delete**

Removes an item or user from Recombee using its ID.

For example, when a listing is permanently deleted from Zhantila, its corresponding item can also be removed from Recombee.

Important: temporary unavailability or zero stock should normally be handled through properties and filters, not by deleting the item. Deleting an item also removes its associated interaction history.

## 3. What are interactions?

Interactions represent what users do with listings. Recombee learns from these activities to understand user interests.

We will support the following operations:

| Zhantila activity | Recombee operation               | Meaning                                              |
| ----------------- | -------------------------------- | ---------------------------------------------------- |
| View              | `AddDetailView`                  | User viewed a listing.                               |
| Like              | AddRating                        | User liked or unliked a listing.                     |
| Wishlist          | `AddBookmark` / `DeleteBookmark` | User added or removed a listing from their wishlist. |
| Rating            | `AddRating`                      | User submitted a numerical rating.                   |
| Purchase          | `AddPurchase`                    | User purchased a listing.                            |

A few important distinctions:

- Views, ratings, and purchases are recorded as new interactions.
- Likes and wishlist entries need to support both creation and removal.
- A purchase should represent an actual completed purchase, not merely adding something to a cart.
- When an interaction comes from a recommendation, we should pass its `recommId` where supported so Recombee can measure recommendation performance.

**Important consideration about likes:** Likes uses AddRating with a pre determined rate value as it is the closest recombee's interaction representation. Recombee's `AddRating` represents a numerical rating, not a generic like. We must not accidentally treat a like and a customer's actual star rating as identical signals. Their mapping into Recombee needs to preserve their separate meanings.

## 4. Recommendation domain operations

Unlike our conventional CRUD domains, this domain does not need to repeat the same Controller → Service → Repository structure for every operation. Most of its responsibility is communicating with an external recommendation engine.

We will organize its operations into the following groups.

### A. Item operations

Items represent Zhantila listings inside Recombee.

- **Create:** Create an item using `listing_id`.
- **Set:** Set or update its properties.
- **Delete:** Remove the item using `listing_id`.

### B. User operations

Users represent Zhantila users inside Recombee.

- **Create:** Create a user using the Zhantila user ID.
- **Set:** Set or update user properties.
- **Delete:** Remove the user using their ID.

### C. Interaction operations

- **View:** Create a view interaction.
- **Like:** Create or delete a like interaction.
- **Wishlist:** Create or delete a bookmark interaction.
- **Rating:** Create a numerical rating interaction.
- **Purchase:** Create a purchase interaction.

### D. Recommendation operation

The main operation is `getRecommendation`.

It requests personalized listing recommendations from Recombee for a particular user.

This operation will support the following behavior:

**Location boosting**

Listings in the same location as the user should receive a higher recommendation score.

For example, if the user and listing have the same city, the listing gets boosted. Listings in other cities remain eligible; they simply receive less preference.

Location is a boosting factor, not a strict location filter.

**Availability filter**

Listings with `is_available = false` must not appear in recommendations.

**Stock filter**

Listings with no available stock must not appear in recommendations.

**Search**

We also need to support searching listings through Recombee's search capabilities. Search is distinct from personalized recommendation retrieval.

**Count / limit**

The recommendation request must support a count, determining how many recommended items are requested.

## 5. Filtering versus boosting

These are two different concepts in Recombee.

**Filtering** determines whether an item is eligible.

For example:

- `is_available` must be true.
- Stock must be greater than zero.

If a listing fails the filter, it is excluded.

**Boosting** influences the ranking of eligible items.

For example:

- Same-location listings receive a higher score.

Boosting does not guarantee that a listing will appear first. Recombee still considers its recommendation relevance.

## 6. How recommendations interact with Listings

This is particularly important.

Recombee returns listing IDs because it is responsible for recommendation and ranking, not for serving Zhantila's complete listing records.

The flow is:

1. The Recommendation domain requests recommendations from Recombee.
2. Recombee returns an ordered collection of listing IDs.
3. Zhantila uses those IDs to retrieve the corresponding listing records through the Listings domain.
4. Listings supplies the actual listing data required by the application.
5. The original recommendation order must be preserved when returning the listings.

We should not duplicate the entire Listings domain inside Recombee or treat Recombee as the source of truth for listing details.

## 7. Why recommendation results are cached

Recommendation requests should not need to be sent to Recombee every time the user requests another page of listings.

We will use Redis to maintain a recommendation buffer.

The flow is:

1. Request an initial recommendation batch from Recombee.
2. Receive the ordered listing IDs and `recommId`.
3. Store the IDs in Redis as an ordered buffer.
4. Consume and remove IDs from that buffer when the user requests listings.
5. When more recommendations are needed, use `recommId` to request the next batch from the same recommendation result.
6. Add the new IDs to the buffer.

This gives us a continuous recommendation feed without repeatedly starting an entirely new recommendation request which will slow the system down.

The cache is for recommendation IDs and their pagination state, not a replacement for the actual listing records in PostgreSQL.

---

# Part 2: Location Domain Redesign

## 1. How the old Location system works

Our existing Location domain maintains a universal collection of geographical locations in our own database.

We have Location and LocationRequest databases/domains.

The system works roughly like this:

1. Users select locations from our existing geographical records.
2. If a required location does not exist, the user submits a LocationRequest.
3. The request must be handled so the missing location can be added to the universal location collection.
4. Once the location exists, users can select it.

This means we need to maintain geographical records ourselves, implement location creation, updating and deletion, and handle requests for missing locations.

That introduces unnecessary responsibility: Zhantila has to maintain a geographical catalogue instead of using an existing geographical data provider.

## 2. What is changing?

We are replacing the universal location catalogue with **Geoapify**.

Geoapify provides geographical search and geocoding services. Instead of maintaining our own universal location records, we will use Geoapify to discover and resolve locations.

The new Location domain will no longer provide universal location Create, Update, or Delete operations.

We will remove:

- The old Location database.
- The LocationRequest database/domain.
- Location creation, updating, and deletion operations.
- The workflow for requesting missing locations.

## 3. How the new Location system works

The new Location domain will primarily provide:

- **Get All:** Search for locations and return matching location suggestions.
- **Get One:** Resolve or retrieve a particular location using the supported location lookup mechanism.

**Note:&#x20;**&#x41; location lookup mechanism is not determined yet.

The backend communicates with Geoapify, normalizes its responses into Zhantila's own response format, and provides them to the frontend.

The frontend is responsible for displaying the map, presenting location suggestions, and allowing users to select a location.

When a user selects a location, the relevant location information is saved with the entity that owns it, where applicable. We no longer need to create a universal Location record just to make that selection possible.

## 4. Why LocationRequest is no longer necessary

Previously, a LocationRequest existed because our database might not contain the location a user wanted.

With Geoapify, users can search for locations that are not already stored in our database.

Therefore:

- We no longer need users to request that a missing location be created.
- We no longer need an administrator to maintain a universal geographical catalogue.
- We no longer need universal location CRUD operations.

The Location domain becomes an integration with a geographical provider rather than a domain responsible for maintaining geographical records.

---

# Final implementation direction

**Recommendation**

- Integrate Recombee with recommendation domain
- Implement item and user synchronization.
- Implement the required interactions.
- Implement recommendation retrieval, filtering, boosting, search, and count.
- Maintain recommendation buffering and pagination through Redis.
- Avoid repeating the conventional service/repository architecture where it adds no value.

**Location**

- Integrate Geoapify.
- Keep location search and lookup operations.
- Normalize provider responses into Zhantila contracts.
- Remove the old universal Location and LocationRequest systems.
- Remove the old Create, Update, and Delete workflows.

The overall goal is to make both domains responsible for what they actually need to do, without maintaining unnecessary internal systems or duplicating responsibilities that already belong to other domains.
