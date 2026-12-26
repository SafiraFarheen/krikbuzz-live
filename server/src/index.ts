import http from "node:http";
import { env } from "./config/env.js";
import { prisma } from "./lib/prisma.js";
import { closeRedisPair } from "./lib/redis.js";
import { createApp } from "./app.js";
import { registerSimulatorHooks } from "./bootstrapHooks.js";
import { realtimeHub } from "./realtime/hub.js";
import { rawWsGateway } from "./realtime/rawWs.js";
import { socketIOGateway } from "./realtime/socketio.js";
import { chatRateLimiter } from "./middleware/rateLimit.js";
import { matchSimulator } from "./services/simulator.service.js";
import { isGeminiEnabled } from "./services/ai.service.js";
import { isPushEnabled } from "./services/push.service.js";

async function bootstrap(): Promise<void> {
  const app = createApp();
  const server = http.createServer(app);

  // Register async post-commit hooks (AI commentary, prediction scoring, G2 summaries, push)
  registerSimulatorHooks();

  // Periodic cleanup for inactive rate-limiter keys
  const pruneTimer = setInterval(() => chatRateLimiter.prune(), 60_000);
  pruneTimer.unref();

  // Optional Redis pub/sub scaling (G1) — no-ops cleanly if REDIS_URL is empty
  await realtimeHub.initRedis().catch((err) => {
    console.warn("[hub] Continuing in local mode (Redis unavailable):", err instanceof Error ? err.message : err);
  });

  // Dual realtime gateways sharing the same HTTP server & hub:
  // 1. Socket.IO (/socket.io/) for the React frontend
  // 2. Native WebSocket (/ws?matchId=<id>&since=<seq>) for the automated contract tests
  await socketIOGateway.attach(server);
  rawWsGateway.attach(server);

  server.listen(env.PORT, () => {
    console.log(`[server] Krikbuzz Live (${env.INSTANCE_ID}) listening on http://localhost:${env.PORT}`);
    console.log(`[server] Swagger UI docs:   http://localhost:${env.PORT}/docs`);
    console.log(`[server] Native WebSocket:  ws://localhost:${env.PORT}/ws?matchId=demo&since=0`);
    console.log(`[server] Hub mode:          ${realtimeHub.mode}`);
    console.log(`[server] Gemini AI:         ${isGeminiEnabled() ? env.GEMINI_MODEL : "grounded-fallback (no key)"}`);
    console.log(`[server] Web Push (VAPID):  ${isPushEnabled() ? "enabled" : "disabled"}`);

    // Start always-live demo match simulator
    matchSimulator.start();
  });

  async function shutdown(signal: string): Promise<void> {
    console.log(`[server] Received ${signal}, shutting down gracefully...`);
    clearInterval(pruneTimer);
    matchSimulator.stop();
    await rawWsGateway.close().catch(() => {});
    await socketIOGateway.close().catch(() => {});
    await closeRedisPair().catch(() => {});
    server.close(async () => {
      await prisma.$disconnect().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  }

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

bootstrap().catch((err) => {
  console.error("[server] Fatal startup error:", err);
  process.exit(1);
});
