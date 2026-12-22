export const LISTING_IMAGES_MAX_FILES_PER_UPLOAD = 5;

export interface NewListingImageRow {
  id: string;
  listingId: string;
  objectKey: string;
  displayOrder: number;
  createdAt: Date;
}

export interface PreparedListingImageUpload {
  id: string;
  objectKey: string;
  contentType: string;
  sizeBytes: number;
  temporaryPath: string;
}
