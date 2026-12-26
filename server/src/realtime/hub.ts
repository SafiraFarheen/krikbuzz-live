import type { BallRecord, ChatMessageDTO, LeaderboardEntry, MatchRecord, PredictionBucket } from "@krikbuzz/shared";
import { env } from "../config/env.js";
import type { InningsScore, ScoreboardSnapshot, ScoreboardSummary } from "../domain/cricket.js";
import { getRedisPair } from "../lib/redis.js";

const REDIS_EVENT_CHANNEL = "krikbuzz:events";

export interface InningsSummaryDTO {
  id?: string;
  matchId: string;
  cycle: number;
  innings: number;
  battingTeam: string;
  scoreSummary: string;
  headline: string;
  highlights: string[];
  source: "gemini" | "template";
  createdAt: string;
}

export type RealtimeMessage =
  | {
      type: "welcome";
      matchId: string;
      lastSeq: number;
      replayedCount: number;
      instanceId: string;
      transport: "ws" | "socket.io";
      serverTime: string;
    }
  | {
      type: "ball";
      seq: number;
      matchId: string;
      ball: BallRecord;
      scoreboard: ScoreboardSummary;
      activeInnings: InningsScore;
      matchStatus: MatchRecord["status"];
      currentInnings: number;
      target: number | null;
      resultText: string | null;
    }
  | {
      type: "commentary";
      seq: number;
      matchId: string;
      commentary: string;
      source: "gemini" | "template";
    }
  | {
      type: "chat";
      matchId: string;
      message: ChatMessageDTO;
    }
  | {
      type: "prediction_scored";
      matchId: string;
      innings: number;
      over: number;
      actualRuns: number;
      winningBucket: PredictionBucket;
      leaderboard: LeaderboardEntry[];
    }
  | {
      type: "innings_summary";
      matchId: string;
      summary: InningsSummaryDTO;
    }
  | {
      type: "match_reset";
      matchId: string;
      match: MatchRecord;
      scoreboard: ScoreboardSnapshot;
    }
  | { type: "pong"; ts: number };

interface RedisEnvelope {
  origin: string;
  matchId: string;
  message: RealtimeMessage;
}

export type LocalSink = (matchId: string, message: RealtimeMessage) => void;

/**
 * Unified pub/sub fan-out hub shared by BOTH:
 * - Native `/ws?matchId=<id>&since=<seq>` (evaluation contract)
 * - Socket.IO rooms (React UI)
 *
 * When REDIS_URL is configured, every published message is fanned out via Redis pub/sub
 * so multiple API instances deliver to all connected fans regardless of which instance
 * accepted the simulator write or chat request (G1).
 */
export class RealtimeHub {
  private sinks: LocalSink[] = [];
  private redisSubscribed = false;
  public mode: "local" | "redis" = "local";

  registerSink(sink: LocalSink): void {
    this.sinks.push(sink);
  }

  async initRedis(): Promise<void> {
    const redis = await getRedisPair();
    if (!redis || this.redisSubscribed) return;

    await redis.sub.subscribe(REDIS_EVENT_CHANNEL);
    redis.sub.on("message", (_channel: string, raw: string) => {
      try {
        const envelope = JSON.parse(raw) as RedisEnvelope;
        if (envelope.origin === env.INSTANCE_ID) return; // already dispatched locally
        this.dispatchLocal(envelope.matchId, envelope.message);
      } catch (err) {
        console.warn("[hub] Failed to parse Redis message:", err);
      }
    });

    this.redisSubscribed = true;
    this.mode = "redis";
    console.log(`[hub] Redis pub/sub active on "${REDIS_EVENT_CHANNEL}" (instance=${env.INSTANCE_ID})`);
  }

  publish(matchId: string, message: RealtimeMessage): void {
    // Immediate local fan-out (<1ms latency)
    this.dispatchLocal(matchId, message);

    // Best-effort cross-instance fan-out when Redis is active
    if (this.mode === "redis") {
      void getRedisPair()
        .then((redis) => {
          if (!redis) return;
          const envelope: RedisEnvelope = {
            origin: env.INSTANCE_ID,
            matchId,
            message,
          };
          return redis.pub.publish(REDIS_EVENT_CHANNEL, JSON.stringify(envelope));
        })
        .catch((err) => {
          console.error("[hub] Redis publish failed:", err instanceof Error ? err.message : err);
        });
    }
  }

  private dispatchLocal(matchId: string, message: RealtimeMessage): void {
    for (const sink of this.sinks) {
      sink(matchId, message);
    }
  }
}

export const realtimeHub = new RealtimeHub();
