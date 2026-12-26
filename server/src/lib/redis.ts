import { Redis } from "ioredis";
import { env } from "../config/env.js";

export interface RedisPair {
  pub: Redis;
  sub: Redis;
}

let pair: RedisPair | null = null;

/**
 * Initializes a Redis pub/sub connection pair when REDIS_URL is configured (G1).
 * Returns null gracefully when REDIS_URL is empty so single-node local dev works zero-config.
 */
export async function getRedisPair(): Promise<RedisPair | null> {
  if (!env.REDIS_URL) return null;
  if (pair) return pair;

  const pub = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 3,
    lazyConnect: true,
  });
  const sub = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 3,
    lazyConnect: true,
  });

  pub.on("error", (err: Error) => console.error("[redis:pub] error:", err.message));
  sub.on("error", (err: Error) => console.error("[redis:sub] error:", err.message));

  await Promise.all([pub.connect(), sub.connect()]);
  pair = { pub, sub };
  console.log(`[redis] Connected pub/sub clients (instance=${env.INSTANCE_ID})`);
  return pair;
}

export async function closeRedisPair(): Promise<void> {
  if (!pair) return;
  const active = pair;
  pair = null;
  await Promise.allSettled([active.sub.quit(), active.pub.quit()]);
}
