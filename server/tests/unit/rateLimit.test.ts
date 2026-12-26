import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SlidingWindowRateLimiter } from "../../src/middleware/rateLimit.js";

describe("sliding-window chat rate limiter", () => {
  it("allows 5 messages within 10 seconds and blocks the 6th", () => {
    const limiter = new SlidingWindowRateLimiter(5, 10_000);
    const t0 = 1_000_000;

    for (let i = 0; i < 5; i++) {
      const result = limiter.check("demo:user-1", t0 + i * 500);
      assert.equal(result.allowed, true);
      assert.equal(result.remaining, 4 - i);
    }

    const blocked = limiter.check("demo:user-1", t0 + 3_000);
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterMs > 0);

    // Different user has independent quota
    const otherUser = limiter.check("demo:user-2", t0 + 3_000);
    assert.equal(otherUser.allowed, true);

    // After 10s passes since the first message, a new slot opens
    const afterWindow = limiter.check("demo:user-1", t0 + 10_001);
    assert.equal(afterWindow.allowed, true);
  });
});
