import {
  RecommendationProviderUnavailableError,
  type RecommendationBatch,
  type RecommendationProvider,
} from "../types/recommendations.types";

/**
 * Default provider when Recombee credentials (`RECOMBEE_DATABASE_ID` and
 * `RECOMBEE_PRIVATE_TOKEN`) are absent. Never fabricates personalized scores.
 */
export class UnconfiguredRecommendationProvider implements RecommendationProvider {
  readonly isConfigured = false;

  async getRecommendations(): Promise<RecommendationBatch> {
    throw new RecommendationProviderUnavailableError(
      "Recombee credentials are not configured.",
    );
  }

  async getNextRecommendations(): Promise<RecommendationBatch> {
    throw new RecommendationProviderUnavailableError(
      "Recombee credentials are not configured.",
    );
  }
}
