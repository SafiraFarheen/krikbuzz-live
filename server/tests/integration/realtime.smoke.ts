import assert from "node:assert/strict";
import http from "node:http";
import WebSocket from "ws";
import { createApp } from "../../src/app.js";
import { env } from "../../src/config/env.js";
import { prisma } from "../../src/lib/prisma.js";
import { rawWsGateway } from "../../src/realtime/rawWs.js";
import { socketIOGateway } from "../../src/realtime/socketio.js";

const TEST_MATCH_ID = "smoke-rt-test";
const TEST_FAN_EMAIL = "smoke-rt-fan@krikbuzz.live";
const CLIENT_COUNT = 50;

function waitForOpen(ws: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ws.readyState === WebSocket.OPEN) return resolve();
    ws.once("open", () => resolve());
    ws.once("error", reject);
  });
}

async function run(): Promise<void> {
  const app = createApp();
  const server = http.createServer(app);
  await socketIOGateway.attach(server);
  rawWsGateway.attach(server);

  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  const baseHttp = `http://127.0.0.1:${port}`;
  const baseWs = `ws://127.0.0.1:${port}/ws`;

  const openSockets: WebSocket[] = [];

  try {
    // Cleanup any leftovers from a previous run
    await prisma.match.deleteMany({ where: { id: TEST_MATCH_ID } });
    await prisma.user.deleteMany({ where: { email: TEST_FAN_EMAIL } });

    // Create isolated test match
    await prisma.match.create({
      data: {
        id: TEST_MATCH_ID,
        title: "Smoke Test T5",
        teamA: "India",
        teamB: "Australia",
        teamAShort: "IND",
        teamBShort: "AUS",
        format: "T5",
        maxOvers: 5,
        venue: "Test Stadium",
        status: "live",
        currentInnings: 1,
        cycle: 1,
        lastSeq: 0,
      },
    });

    // 1. Check /docs (Swagger UI) & /openapi.json
    const docsRes = await fetch(`${baseHttp}/docs/`);
    assert.equal(docsRes.status, 200);
    const specRes = await fetch(`${baseHttp}/openapi.json`);
    assert.equal(specRes.status, 200);

    // 2. Check Socket.IO handshake polling endpoint coexists with /ws
    const sioRes = await fetch(`${baseHttp}/socket.io/?EIO=4&transport=polling`);
    assert.equal(sioRes.status, 200);

    // 3. Create fan token & admin token
    const fanRes = await fetch(`${baseHttp}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: TEST_FAN_EMAIL, password: "password123", name: "RT Fan" }),
    });
    const fanToken = ((await fanRes.json()) as { token: string }).token;

    const adminRes = await fetch(`${baseHttp}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: env.adminEmail, password: env.ADMIN_PASSWORD }),
    });
    assert.equal(adminRes.status, 200);
    const adminToken = ((await adminRes.json()) as { token: string }).token;

    // 4. Verify RBAC on POST /api/matches/:id/simulate (401 unauth, 403 fan)
    const unauthSim = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/simulate`, { method: "POST" });
    assert.equal(unauthSim.status, 401);
    const fanSim = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/simulate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${fanToken}` },
    });
    assert.equal(fanSim.status, 403);

    // 5. Simulate 3 balls before connecting clients (seq 1, 2, 3)
    const preSim = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/simulate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ count: 3, event: "FOUR" }),
    });
    assert.equal(preSim.status, 201);

    // Verify REST replay endpoint
    const ballsRes = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/balls?since=1`);
    const ballsBody = (await ballsRes.json()) as { balls: Array<{ seq: number }> };
    assert.deepEqual(
      ballsBody.balls.map((b) => b.seq),
      [2, 3]
    );

    // 6. Connect 50 concurrent native /ws clients (live listeners)
    const receivedSeqs: number[][] = Array.from({ length: CLIENT_COUNT }, () => []);
    const receivedAt: number[] = new Array(CLIENT_COUNT).fill(0);

    const fanoutPromises = Array.from({ length: CLIENT_COUNT }, (_, idx) => {
      const ws = new WebSocket(`${baseWs}?matchId=${TEST_MATCH_ID}&since=3`);
      openSockets.push(ws);
      ws.on("message", (raw) => {
        const msg = JSON.parse(String(raw)) as { type: string; seq?: number };
        if (msg.type === "ball" && typeof msg.seq === "number") {
          receivedSeqs[idx].push(msg.seq);
          if (msg.seq === 4 && receivedAt[idx] === 0) {
            receivedAt[idx] = Date.now();
          }
        }
      });
      return waitForOpen(ws);
    });

    await Promise.all(fanoutPromises);
    // Allow welcome replay frames to finish
    await new Promise((r) => setTimeout(r, 150));

    // Also open a reconnecting client with since=1 -> MUST receive seq 2, 3 in order BEFORE live seq 4!
    const reconnectSeqs: number[] = [];
    const reconnectWs = new WebSocket(`${baseWs}?matchId=${TEST_MATCH_ID}&since=1`);
    openSockets.push(reconnectWs);
    reconnectWs.on("message", (raw) => {
      const msg = JSON.parse(String(raw)) as { type: string; seq?: number };
      if (msg.type === "ball" && typeof msg.seq === "number") {
        reconnectSeqs.push(msg.seq);
      }
    });
    await waitForOpen(reconnectWs);
    await new Promise((r) => setTimeout(r, 150));

    // Trigger live ball seq 4 and measure fan-out latency across all 50 clients
    const t0 = Date.now();
    const liveSim = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/simulate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ count: 1, event: "SIX" }),
    });
    assert.equal(liveSim.status, 201);

    // Wait up to 2s for all 50 clients + reconnecting client to receive seq 4
    const deadline = Date.now() + 2000;
    while (
      Date.now() < deadline &&
      (receivedAt.some((t) => t === 0) || !reconnectSeqs.includes(4))
    ) {
      await new Promise((r) => setTimeout(r, 15));
    }

    const latencies = receivedAt.map((t) => t - t0);
    const maxLatencyMs = Math.max(...latencies);
    const missingClients = receivedAt.filter((t) => t === 0).length;

    assert.equal(missingClients, 0, `${missingClients} of ${CLIENT_COUNT} clients missed seq 4`);
    assert.ok(maxLatencyMs < 1000, `Expected <1000ms fan-out, got ${maxLatencyMs}ms`);
    assert.deepEqual(reconnectSeqs, [2, 3, 4], `Expected exact replay+live [2,3,4], got ${JSON.stringify(reconnectSeqs)}`);

    console.log("REALTIME SMOKE TEST PASSED:", {
      docsStatus: docsRes.status,
      socketIoHandshakeStatus: sioRes.status,
      simulateRbac: { unauth: unauthSim.status, fan: fanSim.status, admin: liveSim.status },
      wsClients: CLIENT_COUNT,
      missingClients,
      maxFanoutLatencyMs: maxLatencyMs,
      reconnectReplaySeqs: reconnectSeqs,
    });
  } finally {
    for (const ws of openSockets) {
      try {
        ws.close();
      } catch {
        // ignore
      }
    }
    await rawWsGateway.close().catch(() => {});
    await socketIOGateway.close().catch(() => {});
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.match.deleteMany({ where: { id: TEST_MATCH_ID } });
    await prisma.user.deleteMany({ where: { email: TEST_FAN_EMAIL } });
    await prisma.$disconnect();
  }
}

run().catch((err) => {
  console.error("REALTIME SMOKE TEST FAILED:", err);
  process.exit(1);
});
