import assert from "node:assert/strict";
import http from "node:http";
import { spawn, type ChildProcess } from "node:child_process";
import WebSocket from "ws";
import { env } from "../../src/config/env.js";
import { prisma } from "../../src/lib/prisma.js";

const TEST_MATCH_ID = "smoke-g1-redis";

function spawnInstance(instanceId: string, port: number): ChildProcess {
  return spawn(
    process.execPath,
    ["--import", "tsx", "src/index.ts"],
    {
      cwd: process.cwd(),
      env: {
        ...process.env,
        INSTANCE_ID: instanceId,
        PORT: String(port),
        SIMULATOR_ENABLED: "false",
      },
      stdio: ["ignore", "pipe", "pipe"],
    }
  );
}

async function waitForHealth(baseUrl: string, timeoutMs = 15_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/health`);
      if (res.ok) return;
    } catch {
      // keep polling briefly until server binds
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Timed out waiting for ${baseUrl}/api/health`);
}

function waitForOpen(ws: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ws.readyState === WebSocket.OPEN) return resolve();
    ws.once("open", () => resolve());
    ws.once("error", reject);
  });
}

async function run(): Promise<void> {
  const port1 = 4101;
  const port2 = 4102;
  const base1 = `http://127.0.0.1:${port1}`;
  const base2 = `http://127.0.0.1:${port2}`;

  await prisma.match.deleteMany({ where: { id: TEST_MATCH_ID } });
  await prisma.match.create({
    data: {
      id: TEST_MATCH_ID,
      title: "G1 Redis Cross-Instance Test",
      teamA: "India",
      teamB: "Australia",
      teamAShort: "IND",
      teamBShort: "AUS",
      format: "T5",
      maxOvers: 5,
      venue: "Mumbai",
      status: "live",
      currentInnings: 1,
      cycle: 1,
      lastSeq: 0,
    },
  });

  const api1 = spawnInstance("api-1", port1);
  const api2 = spawnInstance("api-2", port2);

  let logs1 = "";
  let logs2 = "";
  api1.stdout?.on("data", (d) => (logs1 += String(d)));
  api1.stderr?.on("data", (d) => (logs1 += String(d)));
  api2.stdout?.on("data", (d) => (logs2 += String(d)));
  api2.stderr?.on("data", (d) => (logs2 += String(d)));

  let wsOnApi2: WebSocket | null = null;

  try {
    await Promise.all([waitForHealth(base1), waitForHealth(base2)]);

    assert.ok(logs1.includes("Hub mode:          redis"), `api-1 did not enable Redis:\n${logs1}`);
    assert.ok(logs2.includes("Hub mode:          redis"), `api-2 did not enable Redis:\n${logs2}`);

    // Log in as admin on api-1
    const loginRes = await fetch(`${base1}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: env.adminEmail, password: env.ADMIN_PASSWORD }),
    });
    assert.equal(loginRes.status, 200);
    const { token: adminToken } = (await loginRes.json()) as { token: string };

    // Connect a fan WebSocket strictly to api-2 (port 4102)
    wsOnApi2 = new WebSocket(`ws://127.0.0.1:${port2}/ws?matchId=${TEST_MATCH_ID}&since=0`);
    let receivedBall: { seq: number; event: string } | null = null;
    let receivedAt = 0;
    let welcomeInstance = "";

    wsOnApi2.on("message", (raw) => {
      const msg = JSON.parse(String(raw)) as {
        type: string;
        instanceId?: string;
        seq?: number;
        ball?: { event: string };
      };
      if (msg.type === "welcome" && msg.instanceId) {
        welcomeInstance = msg.instanceId;
      }
      if (msg.type === "ball" && msg.seq === 1) {
        receivedBall = { seq: msg.seq, event: msg.ball?.event ?? "" };
        receivedAt = Date.now();
      }
    });

    await waitForOpen(wsOnApi2);
    await new Promise((r) => setTimeout(r, 250));

    // Simulate ball on api-1 (port 4101) -> MUST arrive on api-2's WebSocket via Redis pub/sub!
    const t0 = Date.now();
    const simRes = await fetch(`${base1}/api/matches/${TEST_MATCH_ID}/simulate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ count: 1, event: "SIX" }),
    });
    assert.equal(simRes.status, 201);

    const deadline = Date.now() + 4000;
    while (!receivedBall && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 15));
    }

    assert.ok(receivedBall, `api-2 WS never received ball from api-1 via Redis.\napi-1:\n${logs1}\napi-2:\n${logs2}`);
    assert.equal(welcomeInstance, "api-2");
    assert.deepEqual(receivedBall, { seq: 1, event: "SIX" });

    console.log("G1 REDIS 2-INSTANCE TEST PASSED:", {
      simulatedOn: "api-1 (:4101)",
      receivedOn: `${welcomeInstance} (:4102)`,
      ball: receivedBall,
      endToEndLatencyMs: receivedAt - t0,
    });
  } finally {
    wsOnApi2?.close();
    api1.kill("SIGTERM");
    api2.kill("SIGTERM");
    await prisma.match.deleteMany({ where: { id: TEST_MATCH_ID } });
    await prisma.$disconnect();
    // Ensure lingering child sockets don't hold event loop
    setTimeout(() => process.exit(0), 200).unref();
  }
}

run().catch((err) => {
  console.error("G1 REDIS 2-INSTANCE TEST FAILED:", err);
  process.exit(1);
});
