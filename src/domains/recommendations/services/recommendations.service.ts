import logger from "../../../cross-cutting/logging/application-logging/logger";
import type { Listings } from "../../../Infrastructure/postgres-sequelize/models/Listings";
import type { ListingImageResponse } from "../../listings/listing-images/response-schemas/listingImages.schema";
import type { ListingImagesService } from "../../listings/listing-images/services/listingImages.service";
import type { ListingsRepository } from "../../listings/repositories/listings.repository";
import type { ListingDto } from "../../listings/response-schemas/listings.schema";
import type { RecommendationBufferService } from "../cache/recommendationBuffer.service";
import type {
  GetRecommendationsInput,
  RecommendationFallbackReason,
  RecommendationProvider,
  RecommendationsResult,
  RecommendationStatus,
} from "../types/recommendations.types";

function toListingDto(
  row: Listings,
  images: ListingImageResponse[],
): ListingDto {
  const shop = row.shop!;
  const sortedTiers = [...(row.product?.wholesaleTiers ?? [])].sort(
    (a, b) => a.minQuantity - b.minQuantity,
  );
  return {
    id: row.id,
    display_name: row.displayName,
    description: row.description ?? null,
    tags: row.tags ?? null,
    listing_type: row.listingType,
    listing_status: row.listingStatus,
    is_reseller_program_active: row.isResellerProgramActive,
    shop: {
      id: shop.id,
      display_name: shop.displayName,
      status: shop.status,
    },
    category: row.category
      ? { id: row.category.id, name: row.category.name }
      : null,
    product: row.product
      ? {
          unit_price: String(row.product.unitPrice),
          stock_quantity: row.product.stockQuantity,
          bulk_only: row.product.bulkOnly,
          min_order_quantity: row.product.minOrderQuantity,
          wholesale_tiers: sortedTiers.map((t) => ({
            id: t.id,
            min_quantity: t.minQuantity,
            unit_price: String(t.unitPrice),
          })),
        }
      : null,
    images: images.map((img) => ({
      id: img.id,
      listing_id: img.listing_id,
      image_url: img.image_url,
      display_order: img.display_order,
      created_at: img.created_at,
    })),
    published_at: row.publishedAt,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  };
}

function isEligiblePublicListing(row: Listings): boolean {
  if (row.deletedAt) return false;
  if (row.listingStatus !== "published") return false;
  if (!row.shop || row.shop.deletedAt) return false;
  if (row.listingType === "product" && row.product && row.product.stockQuantity <= 0) {
    return false;
  }
  return true;
}

export class RecommendationsService {
  constructor(
    private readonly provider: RecommendationProvider,
    private readonly buffer: RecommendationBufferService,
    private readonly listingsRepository: ListingsRepository,
    private readonly listingImagesService: ListingImagesService,
  ) {}

  async getStatus(): Promise<RecommendationStatus> {
    const cacheAvailable = await this.buffer.isAvailable();
    return {
      provider: "recombee",
      configured: this.provider.isConfigured,
      cache_available: cacheAvailable,
    };
  }

  private scopeKey(input: GetRecommendationsInput): string {
    return [
      input.userId ?? "anon",
      input.listingType ?? "all",
      input.categoryId ?? "all",
    ].join(":");
  }

  private async hydrateImagesBulk(rows: Listings[]): Promise<Map<string, ListingImageResponse[]>> {
    const listingIds = rows.map((r) => r.id);
    const map = new Map<string, ListingImageResponse[]>();
    if (listingIds.length === 0) return map;

    const allImages = await this.listingImagesService.getListingImagesByIds(listingIds);
    for (const img of allImages) {
      const bucket = map.get(img.listing_id) ?? [];
      bucket.push(img);
      map.set(img.listing_id, bucket);
    }
    return map;
  }

  async getRecommendations(
    input: GetRecommendationsInput,
  ): Promise<RecommendationsResult> {
    const providerConfigured = this.provider.isConfigured;
    let fallbackReason: RecommendationFallbackReason = "none";

    // Personalized path when Recombee is configured AND user is authenticated.
    if (providerConfigured && input.userId) {
      try {
        const key = this.scopeKey(input);
        if (input.page === 1) {
          await this.buffer.clear(key);
        }

        let buffered = await this.buffer.consumeBatch(key, input.limit);
        let recommId = buffered?.recommId ?? null;
        let orderedIds = buffered?.ids ?? [];

        if (orderedIds.length === 0) {
          const batch = recommId
            ? await this.provider.getNextRecommendations({
                recommId,
                count: Math.max(input.limit * 2, 20),
              })
            : await this.provider.getRecommendations({
                userId: input.userId,
                count: Math.max(input.limit * 2, 20),
                ...(input.listingType ? { listingType: input.listingType } : {}),
                ...(input.categoryId ? { categoryId: input.categoryId } : {}),
              });

          recommId = batch.recommId;
          const unique = Array.from(new Set(batch.listingIds));
          orderedIds = unique.slice(0, input.limit);
          const remainder = unique.slice(input.limit);
          if (remainder.length > 0) {
            await this.buffer.storeBatch(key, recommId, remainder);
          }
        }

        const fetchedRows =
          orderedIds.length > 0
            ? await this.listingsRepository.findByIds(orderedIds)
            : [];
        const rowsById = new Map<string, Listings>();
        for (const row of fetchedRows) {
          rowsById.set(row.id, row);
        }
        const eligibleRows: Listings[] = [];
        for (const id of orderedIds) {
          const row = rowsById.get(id);
          if (row && isEligiblePublicListing(row)) {
            eligibleRows.push(row);
          }
        }

        const imagesByListing = await this.hydrateImagesBulk(eligibleRows);
        return {
          data: eligibleRows.map((row) =>
            toListingDto(row, imagesByListing.get(row.id) ?? []),
          ),
          meta: {
            page: input.page,
            limit: input.limit,
            total: eligibleRows.length,
            source: "recombee",
            provider_configured: true,
            fallback_reason: "none",
            recomm_id: recommId,
          },
        };
      } catch (error) {
        fallbackReason = "provider_error";
        logger.warn(
          { err: error, userId: input.userId },
          "Recombee recommendation call failed; falling back to recent eligible listings.",
        );
      }
    } else if (!providerConfigured) {
      fallbackReason = "provider_unconfigured";
    } else {
      // Anonymous request with configured provider falls back deterministically until anonymous mapping is agreed.
      fallbackReason = "provider_unconfigured";
    }

    // Explicit deterministic real-data fallback: published, non-deleted listings ordered by createdAt DESC, id DESC.
    const { rows, total } = await this.listingsRepository.findAll({
      page: input.page,
      limit: input.limit,
      order: "desc",
      listingType: input.listingType,
      categoryId: input.categoryId,
      publicOnly: true,
    });

    const eligibleRows = rows.filter(isEligiblePublicListing);
    const imagesByListing = await this.hydrateImagesBulk(eligibleRows);

    return {
      data: eligibleRows.map((row) =>
        toListingDto(row, imagesByListing.get(row.id) ?? []),
      ),
      meta: {
        page: input.page,
        limit: input.limit,
        total,
        source: "recent_eligible",
        provider_configured: providerConfigured,
        fallback_reason: fallbackReason,
        recomm_id: null,
      },
    };
  }
}
