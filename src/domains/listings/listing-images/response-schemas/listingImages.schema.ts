import { z } from "zod";

export const listingImageResponseSchema = z.object({
  id: z.uuid(),
  listing_id: z.uuid(),
  image_url: z.url(),
  display_order: z.number().int().nonnegative(),
  created_at: z.date(),
});

export const listingImagesResponseSchema = z.array(
  listingImageResponseSchema,
);

export const deleteListingImageResponseSchema = z.object({
  deleted: z.boolean(),
});

export type ListingImageResponse = z.infer<
  typeof listingImageResponseSchema
>;
export type ListingImagesResponse = z.infer<
  typeof listingImagesResponseSchema
>;
export type DeleteListingImageResponse = z.infer<
  typeof deleteListingImageResponseSchema
>;
