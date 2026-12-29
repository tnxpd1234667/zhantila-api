import { ApplicationError } from "../../../cross-cutting/error_handling/application-error";
import type { ListingType } from "../../../Infrastructure/postgres-sequelize/models/Listings";
import type { ListingDto } from "../../listings/response-schemas/listings.schema";

export type RecommendationSource = "recombee" | "recent_eligible";

export type RecommendationFallbackReason =
  | "none"
  | "provider_unconfigured"
  | "provider_error"
  | "cache_unavailable";

export interface GetRecommendationsInput {
  userId?: string;
  page: number;
  limit: number;
  listingType?: ListingType;
  categoryId?: string;
}

export interface RecommendationBatch {
  recommId: string;
  listingIds: string[];
}

export interface RecommendationsMeta {
  page: number;
  limit: number;
  total: number;
  source: RecommendationSource;
  provider_configured: boolean;
  fallback_reason: RecommendationFallbackReason;
  recomm_id: string | null;
}

export interface RecommendationsResult {
  data: ListingDto[];
  meta: RecommendationsMeta;
}

export interface RecommendationStatus {
  provider: "recombee";
  configured: boolean;
  cache_available: boolean;
}

export interface RecommendationProvider {
  readonly isConfigured: boolean;
  getRecommendations(input: {
    userId: string;
    count: number;
    listingType?: ListingType;
    categoryId?: string;
  }): Promise<RecommendationBatch>;
  getNextRecommendations(input: {
    recommId: string;
    count: number;
  }): Promise<RecommendationBatch>;
}

export class RecommendationProviderUnavailableError extends ApplicationError {
  constructor(message = "Recommendation provider (Recombee) is not configured.") {
    super(message, {
      statusCode: 503,
      code: "RECOMMENDATION_PROVIDER_UNAVAILABLE",
    });
  }
}
