import type Redis from "ioredis";
import logger from "../../../cross-cutting/logging/application-logging/logger";

export interface BufferedRecommendationState {
  recommId: string;
  ids: string[];
}

const DEFAULT_TTL_SECONDS = 60 * 15; // 15 minutes
const MAX_BUFFER_SIZE = 200;

/**
 * Redis-backed ordered recommendation ID buffer (per user + filter scope).
 * Stores ONLY ordered listing IDs and `recommId`, never full listing records.
 * Degrades cleanly if Redis is unreachable.
 */
export class RecommendationBufferService {
  constructor(
    private readonly redis: Redis | null,
    private readonly ttlSeconds: number = DEFAULT_TTL_SECONDS,
  ) {}

  private bufferKey(scopeKey: string): string {
    return `zhantila:rec:buf:${scopeKey}`;
  }

  private metaKey(scopeKey: string): string {
    return `zhantila:rec:meta:${scopeKey}`;
  }

  async isAvailable(): Promise<boolean> {
    if (!this.redis) return false;
    try {
      const pong = await this.redis.ping();
      return pong === "PONG";
    } catch {
      return false;
    }
  }

  async storeBatch(
    scopeKey: string,
    recommId: string,
    listingIds: string[],
  ): Promise<void> {
    if (!this.redis || listingIds.length === 0) return;
    try {
      const uniqueIds = Array.from(new Set(listingIds)).slice(0, MAX_BUFFER_SIZE);
      const bKey = this.bufferKey(scopeKey);
      const mKey = this.metaKey(scopeKey);
      const pipeline = this.redis.pipeline();
      pipeline.del(bKey);
      pipeline.rpush(bKey, ...uniqueIds);
      pipeline.expire(bKey, this.ttlSeconds);
      pipeline.set(mKey, recommId, "EX", this.ttlSeconds);
      await pipeline.exec();
    } catch (error) {
      logger.warn({ err: error, scopeKey }, "Failed to store recommendation buffer in Redis.");
    }
  }

  async consumeBatch(
    scopeKey: string,
    count: number,
  ): Promise<BufferedRecommendationState | null> {
    if (!this.redis || count <= 0) return null;
    try {
      const bKey = this.bufferKey(scopeKey);
      const mKey = this.metaKey(scopeKey);
      const recommId = await this.redis.get(mKey);
      if (!recommId) return null;

      const popped = await this.redis.lpop(bKey, count);
      if (!popped || popped.length === 0) {
        return { recommId, ids: [] };
      }
      const ids = Array.isArray(popped) ? popped : [popped];
      return { recommId, ids };
    } catch (error) {
      logger.warn({ err: error, scopeKey }, "Failed to consume recommendation buffer from Redis.");
      return null;
    }
  }

  async clear(scopeKey: string): Promise<void> {
    if (!this.redis) return;
    try {
      await this.redis.del(this.bufferKey(scopeKey), this.metaKey(scopeKey));
    } catch (error) {
      logger.warn({ err: error, scopeKey }, "Failed to clear recommendation buffer in Redis.");
    }
  }
}
