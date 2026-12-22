# Listing Images Subdomain

## Responsibility

Listing Images owns image metadata for listings: uploading image files,
retrieving a listing's images, deleting an image, and checking whether an
image's metadata and stored object agree.

It is an **internal subdomain**. It has no HTTP controllers, routes, or
OpenAPI operations. A future Listings service is expected to authorize the
caller and confirm that the listing exists before calling
`ListingImagesService`. Listing Images performs neither check.

The public entry point is `ListingImagesService` in
`services/listingImages.service.ts`. It composes the focused services and does
not contain business logic of its own.

## Folder structure

```text
listing-images/
├── services/
│   ├── listingImages.service.ts      # public entry point / composition
│   ├── uploadListingImages.service.ts
│   ├── getListingImages.service.ts   # getOne, getAll, getByIds together
│   ├── deleteListingImages.service.ts
│   ├── existsListingImage.service.ts
│   ├── listingImage.mapper.ts        # model row -> API response
│   └── index.ts
├── repositories/
│   ├── uploadListingImages.repository.ts
│   ├── getListingImages.repository.ts
│   ├── deleteListingImages.repository.ts
│   ├── existsListingImages.repository.ts
│   └── index.ts
├── response-schemas/
├── types/
├── errors/
├── tests/unit/{services,repositories}/
├── index.ts
└── README.md
```

Persistence models and migrations stay in
`src/Infrastructure/postgres-sequelize/` because they are infrastructure, not
domain code.

## Normal flows

### Upload — `UploadListingImagesService.uploadListingImages`

1. Validate the request (1-5 files, non-negative integer display order when
   supplied).
2. Verify the real file content with `verifyImageFiles` (header-level check,
   not a full decode).
3. Generate one UUID and object key per file, e.g.
   `listings/{listingId}/{imageId}.{ext}`.
4. Stream each temporary file to `ObjectStorage`.
5. Resolve the starting display order inside a transaction:
   - omitted: `max(display_order) + 1`;
   - supplied: shift existing rows down and insert at that position.
6. Bulk-insert `listing_images` rows (`object_key`, `display_order` only).
7. Return API responses whose `image_url` is derived from
   `ObjectStorage.getPublicUrl(object_key)`.

Multer is not applied here. The shared upload middleware writes temporary
files; a future route must pass its `req.files` into this service. The shared
middleware allows up to 10 files, while this subdomain intentionally accepts at
most `LISTING_IMAGES_MAX_FILES_PER_UPLOAD` (5) per call. A listing may still
hold more images across multiple uploads.

### Retrieval — `GetListingImagesService`

- `getOneListingImage`: first image by `display_order ASC, id ASC`, or
  `ListingImageNotFoundError`.
- `getAllListingImages`: every image for one listing.
- `getListingImagesByIds`: one `WHERE listing_id IN (...)` query for many
  listings, avoiding N+1 queries.

All reads map rows through `listingImage.mapper.ts` so the stored object key
never leaves the API.

### Deletion — `DeleteListingImagesService`

1. Load the image scoped to its listing.
2. Reject when the record is missing, the supplied object key does not match,
   or the record exists but the object is missing.
3. Delete the object from storage.
4. Delete the metadata row.
5. Compact later display orders (`display_order - 1`) in the same transaction.

### Exists — `ExistsListingImageService`

Checks PostgreSQL (`id` + `object_key`) and object storage independently. Both
absent => `false`; both present => `true`; one-sided => throws
`ListingImageStorageMismatchError`. Genuine storage errors are propagated
unchanged.

## Storage and transaction boundaries

- **PostgreSQL and object storage do not share an atomic transaction.** There
  is no distributed transaction here. The code uses ordering and compensation
  instead.
- Uploads write objects first. If a later upload or the database write fails,
  keys already uploaded for that attempt are deleted (compensation).
- Deletes remove the object before committing the metadata deletion. This
  keeps metadata intact when storage deletion fails, but a commit failure after
  the object is gone can leave a row pointing at a missing object.
- Owned transactions (created because the caller passed none) are committed or
  rolled back by the service. An externally supplied transaction is never
  committed or rolled back by this subdomain.

## Failure scenarios and recovery

### Partial upload failure

If the second of several uploads fails, earlier objects from that attempt are
deleted before the error is returned. Temporary files are always removed in a
`finally` block. If compensation itself fails, the service logs a warning with
the affected object keys; those objects become orphans with no metadata row.

### Object storage succeeded but database insertion failed

The owned transaction is rolled back and every object uploaded in that attempt
is deleted. The request fails; no `listing_images` rows remain. If compensation
fails, the objects are orphans and can be removed after confirming no row
references them.

### Storage deletion succeeded but database deletion failed

The transaction is rolled back, so the metadata row remains while the object is
gone. The service logs an error describing this. A plain retry will fail with
`ListingImageStorageMismatchError` because the object no longer exists, so
recover manually: remove the dangling `listing_images` row and compact later
display orders for that listing.

### Identifying metadata/storage mismatches

Use `existsListingImage(imageId, objectKey)` to detect a one-sided result. To
find orphan objects, list storage keys under `listings/{listingId}/` and compare
them with `listing_images.object_key` for that listing. Temporary files are
never stored in the database.

### Incorrect or duplicate display orders

Inspect with:

```sql
SELECT id, listing_id, object_key, display_order
FROM listing_images
WHERE listing_id = :listingId
ORDER BY display_order, id;
```

Duplicate or gapped orders can result from concurrent uploads because no row
lock is taken while choosing `max(display_order)`. Renumber deterministically
inside a transaction (delete/insert concurrency should be stopped first):

```sql
WITH ranked AS (
  SELECT id, row_number() OVER (ORDER BY display_order, id) - 1 AS new_order
  FROM listing_images
  WHERE listing_id = :listingId
)
UPDATE listing_images AS li
SET display_order = ranked.new_order
FROM ranked
WHERE li.id = ranked.id;
```

### Safe retries

- Uploads are **not idempotent**. Every call creates new UUIDs and object keys,
  so retrying after an ambiguous failure can create duplicate rows and shift
  display order twice. Check existing rows for the listing before retrying.
- Deleting an orphan object (no metadata row) is safe; deleting an object that
  a row still references is not.
- Do not blindly retry a delete that already removed the object; use the
  mismatch path above and clean up the dangling row.

## Logging

Services use the shared pino logger at
`src/cross-cutting/logging/application-logging/logger.ts`. Logs include an
`operation` field (`listing-images.upload`, `listing-images.get-one`,
`listing-images.get-all`, `listing-images.get-by-ids`,
`listing-images.delete`, `listing-images.exists`,
`listing-images.upload.compensation`) plus `listingId` / `imageId` where
relevant. Object keys are logged only for compensation cleanup. Credentials,
signed URLs, and file contents are never logged.

## Running the unit tests

From the repository root:

```bash
npx jest src/domains/listings/listing-images
```
