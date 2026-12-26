import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer, type Socket } from "socket.io";
import { createAdapter } from "@socket.io/redis-adapter";
import { env } from "../config/env.js";
import { buildScoreboardSnapshot } from "../domain/cricket.js";
import { getRedisPair } from "../lib/redis.js";
import { getBallsSince, getCycleBalls, getMatchById } from "../services/match.service.js";
import { realtimeHub, type RealtimeMessage } from "./hub.js";

interface JoinPayload {
  matchId?: string;
  since?: number | null;
}

interface SocketReplayState {
  matchId: string;
  replaying: boolean;
  pendingLive: RealtimeMessage[];
  lastSentSeq: number;
}

/**
 * Socket.IO gateway for the React frontend.
 * Shares the exact same `realtimeHub` and replay-before-live guarantees as `/ws`.
 */
export class SocketIOGateway {
  private io: SocketIOServer | null = null;
  private socketStates = new Map<string, SocketReplayState>();

  constructor() {
    realtimeHub.registerSink((matchId, message) => this.fanOut(matchId, message));
  }

  async attach(server: HttpServer): Promise<void> {
    this.io = new SocketIOServer(server, {
      path: "/socket.io",
      cors: {
        origin: env.corsOrigins.length === 1 && env.corsOrigins[0] === "*" ? true : env.corsOrigins,
        credentials: true,
      },
      transports: ["websocket", "polling"],
    });

    // Attach Redis adapter when REDIS_URL is configured (G1)
    const redis = await getRedisPair();
    if (redis) {
      this.io.adapter(createAdapter(redis.pub, redis.sub));
      console.log(`[socket.io] Redis adapter attached (instance=${env.INSTANCE_ID})`);
    }

    this.io.on("connection", (socket: Socket) => {
      const queryMatchId = typeof socket.handshake.query.matchId === "string"
        ? socket.handshake.query.matchId
        : undefined;
      const querySince = typeof socket.handshake.query.since === "string"
        ? Number(socket.handshake.query.since)
        : NaN;

      if (queryMatchId) {
        void this.joinMatch(socket, {
          matchId: queryMatchId,
          since: Number.isFinite(querySince) && querySince >= 0 ? querySince : null,
        });
      }

      socket.on("match:join", (payload: JoinPayload) => {
        void this.joinMatch(socket, payload);
      });

      socket.on("disconnect", () => {
        this.socketStates.delete(socket.id);
      });
    });
  }

  private async joinMatch(socket: Socket, payload: JoinPayload): Promise<void> {
    const matchId = (payload.matchId ?? "demo").trim() || "demo";
    const sinceSeq =
      typeof payload.since === "number" && Number.isFinite(payload.since) && payload.since >= 0
        ? Math.floor(payload.since)
        : null;

    // Leave previous match room cleanly
    const prevState = this.socketStates.get(socket.id);
    if (prevState && prevState.matchId !== matchId) {
      await socket.leave(`match:${prevState.matchId}`);
    }

    const state: SocketReplayState = {
      matchId,
      replaying: true,
      pendingLive: [],
      lastSentSeq: sinceSeq ?? 0,
    };
    this.socketStates.set(socket.id, state);
    await socket.join(`match:${matchId}`);

    try {
      const match = await getMatchById(matchId);
      if (!match) {
        socket.emit("welcome", {
          type: "welcome",
          matchId,
          lastSeq: 0,
          replayedCount: 0,
          instanceId: env.INSTANCE_ID,
          transport: "socket.io",
          serverTime: new Date().toISOString(),
        } satisfies RealtimeMessage);
        state.replaying = false;
        state.pendingLive = [];
        return;
      }

      const missedBalls =
        sinceSeq !== null && sinceSeq < match.lastSeq
          ? await getBallsSince(matchId, sinceSeq, 1000)
          : [];

      socket.emit("welcome", {
        type: "welcome",
        matchId,
        lastSeq: match.lastSeq,
        replayedCount: missedBalls.length,
        instanceId: env.INSTANCE_ID,
        transport: "socket.io",
        serverTime: new Date().toISOString(),
      } satisfies RealtimeMessage);

      if (missedBalls.length > 0) {
        const cycleBalls = await getCycleBalls(matchId, match.cycle);
        const snapshot = buildScoreboardSnapshot(match, cycleBalls);

        for (const ball of missedBalls) {
          socket.emit("ball", {
            type: "ball",
            seq: ball.seq,
            matchId,
            ball,
            scoreboard: snapshot.summary,
            activeInnings: snapshot.activeInnings,
            matchStatus: match.status,
            currentInnings: match.currentInnings,
            target: match.target,
            resultText: match.resultText,
          } satisfies RealtimeMessage);
          if (ball.seq > state.lastSentSeq) {
            state.lastSentSeq = ball.seq;
          }
        }
      }

      // Drain queued live messages skipping already-replayed seqs
      const queued = state.pendingLive;
      state.pendingLive = [];
      state.replaying = false;

      for (const msg of queued) {
        if (msg.type === "ball" && msg.seq <= state.lastSentSeq) continue;
        socket.emit(msg.type, msg);
        if (msg.type === "ball" && msg.seq > state.lastSentSeq) {
          state.lastSentSeq = msg.seq;
        }
      }
    } catch (err) {
      console.error("[socket.io] Replay error:", err instanceof Error ? err.message : err);
      state.replaying = false;
      state.pendingLive = [];
    }
  }

  private fanOut(matchId: string, message: RealtimeMessage): void {
    if (!this.io) return;

    // Emit individually only when someone in the room is mid-replay, otherwise emit to room
    const room = this.io.sockets.adapter.rooms.get(`match:${matchId}`);
    if (!room || room.size === 0) return;

    let anyReplaying = false;
    for (const socketId of room) {
      const state = this.socketStates.get(socketId);
      if (state?.replaying) {
        anyReplaying = true;
        break;
      }
    }

    if (!anyReplaying) {
      if (message.type === "ball") {
        for (const socketId of room) {
          const state = this.socketStates.get(socketId);
          if (state && message.seq > state.lastSentSeq) {
            state.lastSentSeq = message.seq;
          }
        }
      }
      this.io.to(`match:${matchId}`).emit(message.type, message);
      return;
    }

    for (const socketId of room) {
      const state = this.socketStates.get(socketId);
      const sock = this.io.sockets.sockets.get(socketId);
      if (!sock || !state) continue;

      if (state.replaying) {
        state.pendingLive.push(message);
        continue;
      }
      if (message.type === "ball") {
        if (message.seq <= state.lastSentSeq) continue;
        state.lastSentSeq = message.seq;
      }
      sock.emit(message.type, message);
    }
  }

  getConnectionCount(): number {
    return this.io?.engine.clientsCount ?? 0;
  }

  async close(): Promise<void> {
    if (!this.io) return;
    await new Promise<void>((resolve) => this.io!.close(() => resolve()));
  }
}

export const socketIOGateway = new SocketIOGateway();
