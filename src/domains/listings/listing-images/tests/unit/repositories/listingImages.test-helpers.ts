import type { NewListingImageRow } from "../../../../../../../src/domains/listings/listing-images/types/listingImages.type";

export const LISTING_ID = "50000000-0000-4000-8000-000000000001";
export const OTHER_LISTING_ID = "50000000-0000-4000-8000-000000000002";
export const IMAGE_ID = "60000000-0000-4000-8000-000000000001";
export const OBJECT_KEY = `listings/${LISTING_ID}/${IMAGE_ID}.png`;

export function buildRow(
  overrides: Partial<NewListingImageRow> = {},
): NewListingImageRow {
  return {
    id: IMAGE_ID,
    listingId: LISTING_ID,
    objectKey: `listings/${LISTING_ID}/${IMAGE_ID}.png`,
    displayOrder: 0,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}
