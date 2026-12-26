import type { Server as HttpServer, IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, WebSocket } from "ws";
import { env } from "../config/env.js";
import { buildScoreboardSnapshot } from "../domain/cricket.js";
import { getBallsSince, getCycleBalls, getMatchById } from "../services/match.service.js";
import { realtimeHub, type RealtimeMessage } from "./hub.js";

const MAX_BUFFERED_BYTES = 1_024 * 1_024; // 1 MB backpressure guard per client

interface WsClientState {
  ws: WebSocket;
  matchId: string;
  replaying: boolean;
  pendingLive: RealtimeMessage[];
  lastSentSeq: number;
  isAlive: boolean;
}

/**
 * Native WebSocket gateway mounted strictly on pathname `/ws`:
 *   ws://host/ws?matchId=<id>&since=<seq>
 *
 * Uses `{ noServer: true }` so Socket.IO upgrades (`/socket.io/...`) and
 * native `/ws` upgrades coexist cleanly on the same HTTP server.
 */
export class RawWsGateway {
  private readonly wss = new WebSocketServer({ noServer: true });
  private readonly rooms = new Map<string, Set<WsClientState>>();
  private heartbeatTimer: NodeJS.Timeout | null = null;

  constructor() {
    realtimeHub.registerSink((matchId, message) => this.fanOut(matchId, message));
  }

  attach(server: HttpServer): void {
    server.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
      const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
      if (url.pathname !== "/ws") {
        // Leave other upgrade paths (e.g. /socket.io/) for Socket.IO
        return;
      }

      this.wss.handleUpgrade(req, socket, head, (ws) => {
        this.wss.emit("connection", ws, req);
      });
    });

    this.wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
      const url = new URL(req.url ?? "/ws", `http://${req.headers.host ?? "localhost"}`);
      const matchId = (url.searchParams.get("matchId") ?? "demo").trim() || "demo";
      const sinceRaw = url.searchParams.get("since");
      const parsedSince = sinceRaw !== null && sinceRaw !== "" ? Number(sinceRaw) : NaN;
      const sinceSeq =
        Number.isFinite(parsedSince) && parsedSince >= 0 ? Math.floor(parsedSince) : null;

      const client: WsClientState = {
        ws,
        matchId,
        replaying: true,
        pendingLive: [],
        lastSentSeq: sinceSeq ?? 0,
        isAlive: true,
      };

      let room = this.rooms.get(matchId);
      if (!room) {
        room = new Set();
        this.rooms.set(matchId, room);
      }
      room.add(client);

      ws.on("pong", () => {
        client.isAlive = true;
      });

      ws.on("message", (raw) => {
        try {
          const parsed = JSON.parse(String(raw)) as { type?: string };
          if (parsed?.type === "ping") {
            this.safeSend(client, JSON.stringify({ type: "pong", ts: Date.now() }));
          }
        } catch {
          // Ignore malformed client frames
        }
      });

      const cleanup = () => {
        const currentRoom = this.rooms.get(matchId);
        if (currentRoom) {
          currentRoom.delete(client);
          if (currentRoom.size === 0) this.rooms.delete(matchId);
        }
      };

      ws.on("close", cleanup);
      ws.on("error", cleanup);

      void this.runReplayBeforeLive(client, matchId, sinceSeq);
    });

    this.heartbeatTimer = setInterval(() => {
      for (const room of this.rooms.values()) {
        for (const client of room) {
          if (!client.isAlive) {
            client.ws.terminate();
            room.delete(client);
            continue;
          }
          client.isAlive = false;
          if (client.ws.readyState === WebSocket.OPEN) {
            client.ws.ping();
          }
        }
      }
    }, 30_000);
    this.heartbeatTimer.unref();
  }

  /**
   * Replay-before-live guarantee:
   * 1. Live messages arriving while DB read runs are buffered in `pendingLive`.
   * 2. Send `welcome`, then every missed ball (`seq > sinceSeq`) strictly ASC.
   * 3. Drain `pendingLive`, skipping any ball with `seq <= lastSentSeq` (zero duplicates!).
   * 4. Switch client to direct live fan-out.
   */
  private async runReplayBeforeLive(
    client: WsClientState,
    matchId: string,
    sinceSeq: number | null
  ): Promise<void> {
    try {
      const match = await getMatchById(matchId);
      if (!match) {
        this.safeSend(
          client,
          JSON.stringify({
            type: "welcome",
            matchId,
            lastSeq: 0,
            replayedCount: 0,
            instanceId: env.INSTANCE_ID,
            transport: "ws",
            serverTime: new Date().toISOString(),
          } satisfies RealtimeMessage)
        );
        client.replaying = false;
        client.pendingLive = [];
        return;
      }

      const missedBalls =
        sinceSeq !== null && sinceSeq < match.lastSeq
          ? await getBallsSince(matchId, sinceSeq, 1000)
          : [];

      if (client.ws.readyState !== WebSocket.OPEN) {
        client.replaying = false;
        client.pendingLive = [];
        return;
      }

      this.safeSend(
        client,
        JSON.stringify({
          type: "welcome",
          matchId,
          lastSeq: match.lastSeq,
          replayedCount: missedBalls.length,
          instanceId: env.INSTANCE_ID,
          transport: "ws",
          serverTime: new Date().toISOString(),
        } satisfies RealtimeMessage)
      );

      if (missedBalls.length > 0) {
        const cycleBalls = await getCycleBalls(matchId, match.cycle);
        const snapshot = buildScoreboardSnapshot(match, cycleBalls);

        for (const ball of missedBalls) {
          this.safeSend(
            client,
            JSON.stringify({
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
            } satisfies RealtimeMessage)
          );
          if (ball.seq > client.lastSentSeq) {
            client.lastSentSeq = ball.seq;
          }
        }
      }

      // Drain buffered live events, skipping duplicates already delivered during replay
      const queued = client.pendingLive;
      client.pendingLive = [];
      client.replaying = false;

      for (const msg of queued) {
        if (msg.type === "ball" && msg.seq <= client.lastSentSeq) {
          continue;
        }
        this.safeSend(client, JSON.stringify(msg));
        if (msg.type === "ball" && msg.seq > client.lastSentSeq) {
          client.lastSentSeq = msg.seq;
        }
      }
    } catch (err) {
      console.error("[rawWs] Replay failed:", err instanceof Error ? err.message : err);
      client.replaying = false;
      client.pendingLive = [];
    }
  }

  private fanOut(matchId: string, message: RealtimeMessage): void {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;

    // Serialize once per room broadcast to save CPU across hundreds/thousands of sockets
    const encoded = JSON.stringify(message);

    for (const client of room) {
      if (client.replaying) {
        client.pendingLive.push(message);
        continue;
      }
      if (message.type === "ball") {
        if (message.seq <= client.lastSentSeq) continue;
        client.lastSentSeq = message.seq;
      }
      this.safeSend(client, encoded);
    }
  }

  private safeSend(client: WsClientState, encoded: string): void {
    if (client.ws.readyState !== WebSocket.OPEN) return;
    if (client.ws.bufferedAmount > MAX_BUFFERED_BYTES) {
      // Protect event loop & memory from slow/stalled clients
      client.ws.terminate();
      return;
    }
    client.ws.send(encoded);
  }

  getConnectionCount(matchId?: string): number {
    if (matchId) return this.rooms.get(matchId)?.size ?? 0;
    let total = 0;
    for (const room of this.rooms.values()) total += room.size;
    return total;
  }

  async close(): Promise<void> {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    await new Promise<void>((resolve) => this.wss.close(() => resolve()));
  }
}

export const rawWsGateway = new RawWsGateway();
