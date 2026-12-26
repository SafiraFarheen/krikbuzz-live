import assert from "node:assert/strict";
import http from "node:http";
import { createApp } from "../../src/app.js";
import { prisma } from "../../src/lib/prisma.js";

const TEST_EMAIL = "smoke-fan-test@krikbuzz.live";

async function run(): Promise<void> {
  const server = http.createServer(createApp());
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  const base = `http://127.0.0.1:${port}`;

  try {
    await prisma.user.deleteMany({ where: { email: TEST_EMAIL } });

    // 1. Signup attempting role escalation ("admin") -> MUST be forced to "fan"
    const signupRes = await fetch(`${base}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: TEST_EMAIL,
        password: "password123",
        name: "Smoke Fan",
        role: "admin",
      }),
    });
    const signupBody = (await signupRes.json()) as { token: string; user: { role: string } };
    assert.equal(signupRes.status, 201);
    assert.equal(signupBody.user.role, "fan");
    assert.ok(signupBody.token);

    // 2. Duplicate signup -> 409
    const dupRes = await fetch(`${base}/api/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: TEST_EMAIL,
        password: "password123",
        name: "Smoke Fan",
      }),
    });
    assert.equal(dupRes.status, 409);

    // 3. Invalid password -> 401
    const badLoginRes = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: TEST_EMAIL, password: "wrong-password" }),
    });
    assert.equal(badLoginRes.status, 401);

    // 4. Valid login -> 200 + token
    const loginRes = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: TEST_EMAIL, password: "password123" }),
    });
    const loginBody = (await loginRes.json()) as { token: string; user: { role: string } };
    assert.equal(loginRes.status, 200);
    assert.equal(loginBody.user.role, "fan");

    // 5. Protected /api/auth/me without and with Bearer token
    const unauthRes = await fetch(`${base}/api/auth/me`);
    assert.equal(unauthRes.status, 401);

    const meRes = await fetch(`${base}/api/auth/me`, {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    const meBody = (await meRes.json()) as { user: { email: string; role: string } };
    assert.equal(meRes.status, 200);
    assert.equal(meBody.user.email, TEST_EMAIL);
    assert.equal(meBody.user.role, "fan");

    console.log("AUTH SMOKE TEST PASSED:", {
      signupStatus: signupRes.status,
      enforcedRole: signupBody.user.role,
      duplicateStatus: dupRes.status,
      badPasswordStatus: badLoginRes.status,
      loginStatus: loginRes.status,
      unauthMeStatus: unauthRes.status,
      authedMeStatus: meRes.status,
    });
  } finally {
    await prisma.user.deleteMany({ where: { email: TEST_EMAIL } });
    await prisma.$disconnect();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

run().catch((err) => {
  console.error("AUTH SMOKE TEST FAILED:", err);
  process.exit(1);
});
