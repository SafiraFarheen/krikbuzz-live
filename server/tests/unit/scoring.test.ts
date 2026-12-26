import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bucketForRuns,
  bucketFromPrisma,
  bucketToPrisma,
  isValidBucket,
  scorePrediction,
} from "../../src/domain/scoring.js";

describe("prediction scoring rules", () => {
  it("maps run totals into the exact bucket", () => {
    assert.equal(bucketForRuns(0), "0-5");
    assert.equal(bucketForRuns(5), "0-5");
    assert.equal(bucketForRuns(6), "6-10");
    assert.equal(bucketForRuns(10), "6-10");
    assert.equal(bucketForRuns(11), "11+");
    assert.equal(bucketForRuns(24), "11+");
  });

  it("awards 10 for exact, 3 for adjacent, and 0 for opposite buckets", () => {
    assert.equal(scorePrediction("0-5", 3), 10);
    assert.equal(scorePrediction("0-5", 8), 3);
    assert.equal(scorePrediction("0-5", 12), 0);

    assert.equal(scorePrediction("6-10", 6), 10);
    assert.equal(scorePrediction("6-10", 2), 3);
    assert.equal(scorePrediction("6-10", 15), 3);

    assert.equal(scorePrediction("11+", 11), 10);
    assert.equal(scorePrediction("11+", 9), 3);
    assert.equal(scorePrediction("11+", 0), 0);
  });

  it("validates bucket strings and round-trips Prisma enum values", () => {
    assert.equal(isValidBucket("0-5"), true);
    assert.equal(isValidBucket("6-10"), true);
    assert.equal(isValidBucket("11+"), true);
    assert.equal(isValidBucket("12+"), false);

    for (const bucket of ["0-5", "6-10", "11+"] as const) {
      assert.equal(bucketFromPrisma(bucketToPrisma(bucket)), bucket);
    }
  });
});
