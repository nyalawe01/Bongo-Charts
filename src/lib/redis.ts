import { Redis } from "@upstash/redis";

let cachedClient: Redis | null | undefined;

export function isRedisConfigured(): boolean {
  const url =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
  return Boolean(url.trim() && token.trim());
}

export function getRedisClient(): Redis | null {
  if (cachedClient !== undefined) return cachedClient;

  const url =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";

  if (!url.trim() || !token.trim()) {
    cachedClient = null;
    return null;
  }

  cachedClient = new Redis({ url: url.trim(), token: token.trim() });
  return cachedClient;
}

export async function getCachedJson<T>(key: string): Promise<T | null> {
  const redis = getRedisClient();
  if (!redis) return null;
  try {
    const val = await redis.get<T>(key);
    return val ?? null;
  } catch {
    return null;
  }
}

export async function setCachedJson(
  key: string,
  value: unknown,
  ttlSeconds: number = 900
): Promise<void> {
  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.set(key, value, { ex: ttlSeconds });
  } catch {
    // Non-fatal: fall back to SQLite seamlessly
  }
}

export async function saveSyncMetaToRedis(meta: {
  trackingWeek: string;
  observedDate: string;
  itemsIngested: number;
  syncedAt: string;
  sources: Array<{ name: string; count: number }>;
}): Promise<void> {
  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.set("bongo:latest_sync_meta", meta);
  } catch {
    // Non-fatal
  }
}
