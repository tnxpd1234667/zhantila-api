import type { ListingStatus, ListingType } from "../../../Infrastructure/postgres-sequelize/models/Listings";
import type { ShopStatus } from "../../../Infrastructure/postgres-sequelize/models/Shops";

export interface ListingImageDto {
  id: string;
  listing_id: string;
  image_url: string;
  display_order: number;
  created_at: Date;
}

export interface WholesaleTierDto {
  id: string;
  min_quantity: number;
  unit_price: string;
}

export interface ProductDto {
  unit_price: string;
  stock_quantity: number;
  bulk_only: boolean;
  min_order_quantity: number;
  wholesale_tiers: WholesaleTierDto[];
}

export interface ListingDto {
  id: string;
  display_name: string;
  description: string | null;
  tags: string[] | null;
  listing_type: ListingType;
  listing_status: ListingStatus | null;
  is_reseller_program_active: boolean;
  shop: {
    id: string;
    display_name: string;
    status: ShopStatus;
  };
  category: {
    id: string;
    name: string;
  } | null;
  product: ProductDto | null;
  images: ListingImageDto[];
  /**
   * True only when the listing mutation committed successfully in PostgreSQL
   * but post-commit image hydration failed. Clients must NOT treat `images: []`
   * as evidence that existing images were deleted when this flag is true.
   */
  images_unavailable?: boolean;
  published_at: Date | null;
  created_at: Date;
  updated_at: Date;
}
