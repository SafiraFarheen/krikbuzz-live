import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Response } from "express";
import {
  hashPassword,
  signToken,
  verifyPassword,
  verifyToken,
} from "../../src/services/auth.service.js";
import {
  requireAdmin,
  requireAuth,
  type AuthenticatedRequest,
} from "../../src/middleware/auth.js";

function createMockRes() {
  let statusCode = 200;
  let body: unknown = null;
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
  } as unknown as Response;
  return { res, getStatus: () => statusCode, getBody: () => body };
}

describe("auth helpers and RBAC middleware", () => {
  it("hashes passwords with unique salts and verifies accurately", () => {
    const hash1 = hashPassword("super-secret-123");
    const hash2 = hashPassword("super-secret-123");
    assert.notEqual(hash1, hash2);
    assert.equal(verifyPassword("super-secret-123", hash1), true);
    assert.equal(verifyPassword("wrong-password", hash1), false);
    assert.equal(verifyPassword("super-secret-123", "malformed"), false);
  });

  it("signs and verifies JWT tokens preserving role", () => {
    const token = signToken({
      id: "00000000-0000-0000-0000-000000000001",
      email: "fan@example.com",
      name: "Aarav",
      role: "fan",
    });
    const decoded = verifyToken(token);
    assert.equal(decoded?.email, "fan@example.com");
    assert.equal(decoded?.role, "fan");
    assert.equal(verifyToken(`${token}tampered`), null);
  });

  it("rejects missing or invalid bearer tokens with 401", () => {
    const req = { headers: {} } as AuthenticatedRequest;
    const mock = createMockRes();
    let nextCalled = false;
    requireAuth(req, mock.res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(mock.getStatus(), 401);
  });

  it("enforces admin role on the server (403 for fan, pass for admin)", () => {
    const fanReq = {
      user: { id: "1", email: "fan@example.com", name: "Fan", role: "fan" },
    } as AuthenticatedRequest;
    const fanMock = createMockRes();
    let fanNext = false;
    requireAdmin(fanReq, fanMock.res, () => {
      fanNext = true;
    });
    assert.equal(fanNext, false);
    assert.equal(fanMock.getStatus(), 403);

    const adminReq = {
      user: { id: "2", email: "admin@krikbuzz.live", name: "Admin", role: "admin" },
    } as AuthenticatedRequest;
    const adminMock = createMockRes();
    let adminNext = false;
    requireAdmin(adminReq, adminMock.res, () => {
      adminNext = true;
    });
    assert.equal(adminNext, true);
  });
});
