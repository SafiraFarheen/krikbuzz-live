import { env } from "../config/env.js";
import { getRedisPair } from "../lib/redis.js";

const REDIS_CACHE_KEY = "krikbuzz:cricketdata:current_matches:v1";

export interface RealMatchTeamInfo {
  name: string;
  shortname: string;
  img?: string;
}

export interface RealMatchScore {
  inning: string;
  runs: number;
  wickets: number;
  overs: number;
}

export interface RealCricketMatch {
  id: string;
  name: string;
  matchType: string;
  status: string;
  venue: string;
  dateTimeGMT: string;
  teams: string[];
  teamInfo: RealMatchTeamInfo[];
  score: RealMatchScore[];
  matchStarted: boolean;
  matchEnded: boolean;
  state: "live" | "upcoming" | "completed";
}

export interface RealScoresResponse {
  enabled: boolean;
  source: "cricketdata.org" | "unconfigured";
  cached: boolean;
  stale: boolean;
  fetchedAt: string | null;
  ttlSeconds: number;
  matches: RealCricketMatch[];
  error?: string;
}

interface CricApiRawMatch {
  id?: string;
  name?: string;
  matchType?: string;
  status?: string;
  venue?: string;
  dateTimeGMT?: string;
  teams?: string[];
  teamInfo?: Array<{ name?: string; shortname?: string; img?: string }>;
  score?: Array<{ r?: number; w?: number; o?: number; inning?: string }>;
  matchStarted?: boolean;
  matchEnded?: boolean;
}

interface CricApiPayload {
  status?: string;
  data?: CricApiRawMatch[];
  reason?: string;
}

interface CachedEntry {
  fetchedAt: string;
  expiresAt: number;
  matches: RealCricketMatch[];
}

let memoryCache: CachedEntry | null = null;
let inFlightFetch: Promise<RealScoresResponse> | null = null;

function normalizeMatch(raw: CricApiRawMatch): RealCricketMatch | null {
  if (!raw.id || !raw.name) return null;
  const started = Boolean(raw.matchStarted);
  const ended = Boolean(raw.matchEnded);
  const state: RealCricketMatch["state"] = started && !ended ? "live" : ended ? "completed" : "upcoming";

  return {
    id: String(raw.id),
    name: String(raw.name),
    matchType: String(raw.matchType ?? "match").toUpperCase(),
    status: String(raw.status ?? ""),
    venue: String(raw.venue ?? "TBA"),
    dateTimeGMT: String(raw.dateTimeGMT ?? ""),
    teams: Array.isArray(raw.teams) ? raw.teams.map(String) : [],
    teamInfo: Array.isArray(raw.teamInfo)
      ? raw.teamInfo.map((t) => ({
          name: String(t.name ?? ""),
          shortname: String(t.shortname ?? ""),
          img: typeof t.img === "string" && t.img.startsWith("http") ? t.img : undefined,
        }))
      : [],
    score: Array.isArray(raw.score)
      ? raw.score.map((s) => ({
          inning: String(s.inning ?? "Innings"),
          runs: Number(s.r ?? 0),
          wickets: Number(s.w ?? 0),
          overs: Number(s.o ?? 0),
        }))
      : [],
    matchStarted: started,
    matchEnded: ended,
    state,
  };
}

function sortMatches(matches: RealCricketMatch[]): RealCricketMatch[] {
  const rank = (m: RealCricketMatch) => (m.state === "live" ? 0 : m.state === "upcoming" ? 1 : 2);
  return [...matches].sort((a, b) => rank(a) - rank(b));
}

async function readRedisCache(): Promise<CachedEntry | null> {
  try {
    const redis = await getRedisPair();
    if (!redis) return null;
    const raw = await redis.pub.get(REDIS_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CachedEntry;
  } catch {
    return null;
  }
}

async function writeRedisCache(entry: CachedEntry, ttlMs: number): Promise<void> {
  try {
    const redis = await getRedisPair();
    if (!redis) return;
    await redis.pub.set(REDIS_CACHE_KEY, JSON.stringify(entry), "PX", ttlMs);
  } catch {
    // Non-fatal: memory cache still protects API quota
  }
}

/**
 * Fetches real live/recent cricket matches from CricketData.org (`currentMatches`).
 * Protected by:
 * 1. In-memory cache + Redis cache (default 20-minute TTL -> <=72 hits/day across all fans!).
 * 2. Request coalescing (`inFlightFetch`) so 50 concurrent viewers only trigger 1 upstream call.
 * 3. Stale-cache fallback if upstream times out or hits daily quota.
 */
export async function getRealLiveScores(): Promise<RealScoresResponse> {
  const ttlMs = env.CRICKET_API_CACHE_TTL_MS;
  const ttlSeconds = Math.floor(ttlMs / 1000);

  if (!env.CRICKET_API_KEY) {
    return {
      enabled: false,
      source: "unconfigured",
      cached: false,
      stale: false,
      fetchedAt: null,
      ttlSeconds,
      matches: [],
    };
  }

  const now = Date.now();
  if (memoryCache && memoryCache.expiresAt > now) {
    return {
      enabled: true,
      source: "cricketdata.org",
      cached: true,
      stale: false,
      fetchedAt: memoryCache.fetchedAt,
      ttlSeconds,
      matches: memoryCache.matches,
    };
  }

  // Try shared Redis cache across instances / restarts before burning an API credit
  const redisHit = await readRedisCache();
  if (redisHit && redisHit.expiresAt > now) {
    memoryCache = redisHit;
    return {
      enabled: true,
      source: "cricketdata.org",
      cached: true,
      stale: false,
      fetchedAt: redisHit.fetchedAt,
      ttlSeconds,
      matches: redisHit.matches,
    };
  }

  // Coalesce concurrent cache-miss refreshes into a single outbound request
  if (inFlightFetch) return inFlightFetch;

  inFlightFetch = (async (): Promise<RealScoresResponse> => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 8000);
      const url = `https://api.cricapi.com/v1/currentMatches?apikey=${encodeURIComponent(
        env.CRICKET_API_KEY
      )}&offset=0`;

      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timeout);

      const json = (await res.json()) as CricApiPayload;
      if (!res.ok || json.status !== "success" || !Array.isArray(json.data)) {
        throw new Error(json.reason || `CricketData API returned status ${res.status}`);
      }

      const normalized = sortMatches(
        json.data.map(normalizeMatch).filter((m): m is RealCricketMatch => m !== null)
      ).slice(0, 20);

      const entry: CachedEntry = {
        fetchedAt: new Date().toISOString(),
        expiresAt: Date.now() + ttlMs,
        matches: normalized,
      };

      memoryCache = entry;
      await writeRedisCache(entry, ttlMs);

      return {
        enabled: true,
        source: "cricketdata.org",
        cached: false,
        stale: false,
        fetchedAt: entry.fetchedAt,
        ttlSeconds,
        matches: normalized,
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : "Upstream cricket API error";
      console.warn("[cricketApi] Using stale fallback:", message);

      if (memoryCache) {
        return {
          enabled: true,
          source: "cricketdata.org",
          cached: true,
          stale: true,
          fetchedAt: memoryCache.fetchedAt,
          ttlSeconds,
          matches: memoryCache.matches,
          error: message,
        };
      }

      return {
        enabled: true,
        source: "cricketdata.org",
        cached: false,
        stale: true,
        fetchedAt: null,
        ttlSeconds,
        matches: [],
        error: message,
      };
    } finally {
      inFlightFetch = null;
    }
  })();

  return inFlightFetch;
}
