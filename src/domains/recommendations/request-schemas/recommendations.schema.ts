import { z } from "zod";
import { listingTypeSchema } from "../../listings/request-schemas/listings.schema";

export const getRecommendationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  listing_type: listingTypeSchema.optional(),
  category_id: z.uuid().optional(),
});

export type GetRecommendationsQuery = z.infer<typeof getRecommendationsQuerySchema>;
