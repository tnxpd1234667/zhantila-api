import Redis from "ioredis";

const redis = new Redis({
  host: process.env.REDIS_HOST,
  port: Number(process.env.REDIS_PORT),
  password: process.env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: 3,
  lazyConnect: true,
});

redis.on("error", (error: Error) => {
  console.error("Redis connection error:", error);
});

export async function connectRedis(): Promise<void> {
  try {
    await redis.connect();
    console.log("Redis connection established successfully.");
  } catch (error) {
    console.error("Unable to connect to Redis:", error);
    throw error;
  }
}

export default redis;