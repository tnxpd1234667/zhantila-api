import type { ObjectStorage } from "../../../../Infrastructure/object-storage";
import type { ListingImages } from "../../../../Infrastructure/postgres-sequelize/models/ListingImages";
import type { ListingImageResponse } from "../response-schemas/listingImages.schema";

export function toListingImageResponse(
  image: ListingImages,
  objectStorage: ObjectStorage,
): ListingImageResponse {
  return {
    id: image.id,
    listing_id: image.listingId,
    image_url: objectStorage.getPublicUrl(image.objectKey),
    display_order: image.displayOrder,
    created_at: image.createdAt,
  };
}
