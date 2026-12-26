import {
  PREDICTION_BUCKETS,
  PREDICTION_POINTS,
  type PredictionBucket,
} from "@krikbuzz/shared";

export function isValidBucket(value: string): value is PredictionBucket {
  return (PREDICTION_BUCKETS as readonly string[]).includes(value);
}

export function bucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

/**
 * Prediction scoring rule (M4):
 * - 10 points for the exact bucket
 * - 3 points for an adjacent bucket (0-5 <-> 6-10, 6-10 <-> 11+)
 * - 0 points otherwise
 */
export function scorePrediction(predicted: PredictionBucket, actualRuns: number): number {
  const actualBucket = bucketForRuns(actualRuns);
  const diff = Math.abs(
    PREDICTION_BUCKETS.indexOf(predicted) - PREDICTION_BUCKETS.indexOf(actualBucket)
  );
  if (diff === 0) return PREDICTION_POINTS.EXACT;
  if (diff === 1) return PREDICTION_POINTS.ADJACENT;
  return PREDICTION_POINTS.MISS;
}

/**
 * Maps Prisma enum key to public API wire string and vice versa.
 */
export function bucketToPrisma(
  bucket: PredictionBucket
): "ZERO_TO_FIVE" | "SIX_TO_TEN" | "ELEVEN_PLUS" {
  switch (bucket) {
    case "0-5":
      return "ZERO_TO_FIVE";
    case "6-10":
      return "SIX_TO_TEN";
    case "11+":
      return "ELEVEN_PLUS";
  }
}

export function bucketFromPrisma(
  value: "ZERO_TO_FIVE" | "SIX_TO_TEN" | "ELEVEN_PLUS"
): PredictionBucket {
  switch (value) {
    case "ZERO_TO_FIVE":
      return "0-5";
    case "SIX_TO_TEN":
      return "6-10";
    case "ELEVEN_PLUS":
      return "11+";
  }
}
