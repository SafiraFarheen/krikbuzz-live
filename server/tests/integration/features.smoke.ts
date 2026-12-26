import assert from "node:assert/strict";
import http from "node:http";
import WebSocket from "ws";
import { createApp } from "../../src/app.js";
import { registerSimulatorHooks } from "../../src/bootstrapHooks.js";
import { env } from "../../src/config/env.js";
import { prisma } from "../../src/lib/prisma.js";
import { closeRedisPair } from "../../src/lib/redis.js";
import { chatRateLimiter } from "../../src/middleware/rateLimit.js";
import { rawWsGateway } from "../../src/realtime/rawWs.js";
import { socketIOGateway } from "../../src/realtime/socketio.js";

const TEST_MATCH_ID = "smoke-m4-features";
const FAN_EMAIL = "smoke-m4-fan@krikbuzz.live";

function waitForOpen(ws: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ws.readyState === WebSocket.OPEN) return resolve();
    ws.once("open", () => resolve());
    ws.once("error", reject);
  });
}

async function run(): Promise<void> {
  chatRateLimiter.reset();
  registerSimulatorHooks();

  const app = createApp();
  const server = http.createServer(app);
  await socketIOGateway.attach(server);
  rawWsGateway.attach(server);

  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  const baseHttp = `http://127.0.0.1:${port}`;
  const baseWs = `ws://127.0.0.1:${port}/ws`;

  let ws: WebSocket | null = null;

  try {
    await prisma.match.deleteMany({ where: { id: TEST_MATCH_ID } });
    await prisma.user.deleteMany({ where: { email: FAN_EMAIL } });

    // 1-over match so completing 6 legal balls triggers prediction scoring AND G2 innings summary!
    await prisma.match.create({
      data: {
        id: TEST_MATCH_ID,
        title: "M4 Feature Test Match",
        teamA: "India",
        teamB: "Australia",
        teamAShort: "IND",
        teamBShort: "AUS",
        format: "T1",
        maxOvers: 1,
        venue: "Wankhede Stadium, Mumbai",
        status: "live",
        currentInnings: 1,
        cycle: 1,
        lastSeq: 0,
      },
    });

    // Sign up fan & log in admin
    const fanRes = await fetch(`${baseHttp}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: FAN_EMAIL, password: "password123", name: "M4 Fan" }),
    });
    const fanToken = ((await fanRes.json()) as { token: string }).token;

    const adminRes = await fetch(`${baseHttp}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: env.adminEmail, password: env.ADMIN_PASSWORD }),
    });
    const adminToken = ((await adminRes.json()) as { token: string }).token;

    // Connect WS to verify async commentary, prediction_scored, and innings_summary events
    const wsEvents: string[] = [];
    ws = new WebSocket(`${baseWs}?matchId=${TEST_MATCH_ID}&since=0`);
    ws.on("message", (raw) => {
      const msg = JSON.parse(String(raw)) as { type: string };
      wsEvents.push(msg.type);
    });
    await waitForOpen(ws);
    await new Promise((r) => setTimeout(r, 100));

    // 1. Prediction before over 1 starts (6 x FOUR = 24 runs -> bucket "11+")
    const pred1 = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/predictions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: "11+" }),
    });
    assert.equal(pred1.status, 201);

    // Duplicate prediction -> 409
    const predDup = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/predictions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: "0-5" }),
    });
    assert.equal(predDup.status, 409);

    // Simulate 1 ball (FOUR) -> over 1 is now LOCKED
    const sim1 = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ count: 1, event: "FOUR" }),
    });
    assert.equal(sim1.status, 201);

    // Late prediction for locked over -> 409
    const predLate = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/predictions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: "6-10" }),
    });
    assert.equal(predLate.status, 409);

    // Finish remaining 5 legal balls (6 total -> 24 runs -> exact match = 10 pts + G2 summary!)
    const simRest = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/simulate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ count: 5, event: "FOUR" }),
    });
    assert.equal(simRest.status, 201);

    // Wait briefly for async hooks (commentary, prediction scoring, G2 innings summary)
    const deadline = Date.now() + 5000;
    while (
      Date.now() < deadline &&
      (!wsEvents.includes("commentary") ||
        !wsEvents.includes("prediction_scored") ||
        !wsEvents.includes("innings_summary"))
    ) {
      await new Promise((r) => setTimeout(r, 50));
    }

    // Verify leaderboard awards exact 10 points
    const lbRes = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/leaderboard`);
    const lbBody = (await lbRes.json()) as { leaderboard: Array<{ name: string; points: number; exactHits: number }> };
    assert.equal(lbBody.leaderboard[0]?.points, 10);
    assert.equal(lbBody.leaderboard[0]?.exactHits, 1);

    // Verify G2 innings summary persisted with 3 highlights
    const sumRes = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/summaries`);
    const sumBody = (await sumRes.json()) as { summaries: Array<{ highlights: string[] }> };
    assert.equal(sumBody.summaries.length, 1);
    assert.equal(sumBody.summaries[0].highlights.length, 3);

    // 2. Ask the match — grounded stat + out-of-scope refusal
    const askGood = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "Who is the top scorer?" }),
    });
    const askGoodBody = (await askGood.json()) as { answer: string; verified: boolean };
    assert.equal(askGood.status, 200);
    assert.equal(askGoodBody.verified, true);
    assert.match(askGoodBody.answer, /Rohit Sharma/);

    const askWeather = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: "What is the weather forecast today?" }),
    });
    const askWeatherBody = (await askWeather.json()) as { answer: string };
    assert.match(askWeatherBody.answer, /stored ball-by-ball data/i);

    // 3. Chat moderation (422) + rate limit (5 allowed, 6th -> 429)
    const abuseRes = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ text: "you are a total idiot" }),
    });
    assert.equal(abuseRes.status, 422);

    // Rate limiter already recorded the abuse attempt inside the 10s window, so 4 more allowed, then 429!
    for (let i = 0; i < 4; i++) {
      const ok = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${fanToken}` },
        body: JSON.stringify({ text: `Nice boundary #${i + 1}!` }),
      });
      assert.equal(ok.status, 201);
    }
    const rateLimited = await fetch(`${baseHttp}/api/matches/${TEST_MATCH_ID}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ text: "One message too fast!" }),
    });
    assert.equal(rateLimited.status, 429);

    console.log("M4 FULL FEATURES SMOKE TEST PASSED:", {
      predictionCreate: pred1.status,
      predictionDuplicate: predDup.status,
      predictionLocked: predLate.status,
      leaderboardPoints: lbBody.leaderboard[0]?.points,
      inningsSummaryHighlights: sumBody.summaries[0].highlights.length,
      chatAbuseBlocked: abuseRes.status,
      chatRateLimited: rateLimited.status,
      wsEventTypesSeen: [...new Set(wsEvents)],
      askTopScorer: askGoodBody.answer,
    });
  } finally {
    ws?.close();
    await rawWsGateway.close().catch(() => {});
    await socketIOGateway.close().catch(() => {});
    await closeRedisPair().catch(() => {});
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await prisma.match.deleteMany({ where: { id: TEST_MATCH_ID } });
    await prisma.user.deleteMany({ where: { email: FAN_EMAIL } });
    await prisma.$disconnect();
    setTimeout(() => process.exit(0), 100).unref();
  }
}

run().catch((err) => {
  console.error("M4 FULL FEATURES SMOKE TEST FAILED:", err);
  process.exit(1);
});
