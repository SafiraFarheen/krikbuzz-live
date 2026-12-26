import { Prisma } from "@prisma/client";
import type { LeaderboardEntry, PredictionBucket } from "@krikbuzz/shared";
import {
  bucketForRuns,
  bucketFromPrisma,
  bucketToPrisma,
  scorePrediction,
} from "../domain/scoring.js";
import { prisma } from "../lib/prisma.js";

export interface PredictionDTO {
  id: string;
  matchId: string;
  cycle: number;
  userId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  actualRuns: number | null;
  pointsAwarded: number | null;
  scoredAt: string | null;
  createdAt: string;
}

export class PredictionError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = "PredictionError";
  }
}

/**
 * Submits a prediction for `{ innings, over, bucket }`:
 * - Locks the over the moment its first ball (even a wide/no-ball) is stored.
 * - Enforces one prediction per fan per over via Postgres UNIQUE constraint (catches P2002).
 */
export async function submitPrediction(params: {
  matchId: string;
  userId: string;
  innings: number;
  over: number;
  bucket: PredictionBucket;
}): Promise<PredictionDTO> {
  const match = await prisma.match.findUnique({ where: { id: params.matchId } });
  if (!match) {
    throw new PredictionError(404, `Match "${params.matchId}" not found.`);
  }
  if (match.status === "completed") {
    throw new PredictionError(409, "Match is completed; predictions are closed.");
  }
  if (params.innings !== 1 && params.innings !== 2) {
    throw new PredictionError(400, "innings must be 1 or 2.");
  }
  if (params.over < 1 || params.over > match.maxOvers) {
    throw new PredictionError(400, `over must be between 1 and ${match.maxOvers}.`);
  }
  if (match.currentInnings > params.innings) {
    throw new PredictionError(409, `Innings ${params.innings} is already complete.`);
  }

  // Lock check: any delivery (even a wide or no-ball) in this innings+over locks predictions
  const startedBall = await prisma.ball.findFirst({
    where: {
      matchId: params.matchId,
      cycle: match.cycle,
      innings: params.innings,
      overNum: params.over,
    },
    select: { id: true },
  });

  if (startedBall) {
    throw new PredictionError(
      409,
      `Over ${params.over} (innings ${params.innings}) has already started and is locked.`
    );
  }

  try {
    const created = await prisma.prediction.create({
      data: {
        matchId: params.matchId,
        cycle: match.cycle,
        userId: params.userId,
        innings: params.innings,
        overNum: params.over,
        bucket: bucketToPrisma(params.bucket),
      },
    });

    return {
      id: created.id.toString(),
      matchId: created.matchId,
      cycle: created.cycle,
      userId: created.userId,
      innings: created.innings,
      over: created.overNum,
      bucket: bucketFromPrisma(created.bucket),
      actualRuns: created.actualRuns,
      pointsAwarded: created.pointsAwarded,
      scoredAt: created.scoredAt ? created.scoredAt.toISOString() : null,
      createdAt: created.createdAt.toISOString(),
    };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new PredictionError(
        409,
        `You already submitted a prediction for innings ${params.innings}, over ${params.over}.`
      );
    }
    throw err;
  }
}

export async function getUserPredictions(
  matchId: string,
  cycle: number,
  userId: string
): Promise<PredictionDTO[]> {
  const rows = await prisma.prediction.findMany({
    where: { matchId, cycle, userId },
    orderBy: [{ innings: "asc" }, { overNum: "asc" }],
  });

  return rows.map((r) => ({
    id: r.id.toString(),
    matchId: r.matchId,
    cycle: r.cycle,
    userId: r.userId,
    innings: r.innings,
    over: r.overNum,
    bucket: bucketFromPrisma(r.bucket),
    actualRuns: r.actualRuns,
    pointsAwarded: r.pointsAwarded,
    scoredAt: r.scoredAt ? r.scoredAt.toISOString() : null,
    createdAt: r.createdAt.toISOString(),
  }));
}

/**
 * Scores all unscored predictions for a completed over atomically.
 * Points: 10 for exact bucket, 3 for adjacent bucket, 0 otherwise.
 */
export async function scoreOverPredictions(
  matchId: string,
  cycle: number,
  innings: number,
  over: number,
  actualRuns: number
): Promise<{
  scoredCount: number;
  winningBucket: PredictionBucket;
  leaderboard: LeaderboardEntry[];
}> {
  const winningBucket = bucketForRuns(actualRuns);
  const pending = await prisma.prediction.findMany({
    where: {
      matchId,
      cycle,
      innings,
      overNum: over,
      pointsAwarded: null,
    },
    select: { id: true, bucket: true },
  });

  if (pending.length > 0) {
    const now = new Date();
    await prisma.$transaction(
      pending.map((row) =>
        prisma.prediction.update({
          where: { id: row.id },
          data: {
            actualRuns,
            pointsAwarded: scorePrediction(bucketFromPrisma(row.bucket), actualRuns),
            scoredAt: now,
          },
        })
      )
    );
  }

  const leaderboard = await getLeaderboard(matchId);
  return { scoredCount: pending.length, winningBucket, leaderboard };
}

export async function getLeaderboard(matchId: string, limit = 25): Promise<LeaderboardEntry[]> {
  const rows = await prisma.$queryRaw<
    Array<{
      user_id: string;
      name: string;
      points: number;
      predictions: number;
      exact_hits: number;
      adjacent_hits: number;
    }>
  >`
    SELECT
      u.id AS user_id,
      u.name,
      COALESCE(SUM(p.points_awarded), 0)::int AS points,
      COUNT(p.id)::int AS predictions,
      COUNT(*) FILTER (WHERE p.points_awarded = 10)::int AS exact_hits,
      COUNT(*) FILTER (WHERE p.points_awarded = 3)::int AS adjacent_hits
    FROM predictions p
    JOIN users u ON u.id = p.user_id
    WHERE p.match_id = ${matchId} AND p.points_awarded IS NOT NULL
    GROUP BY u.id, u.name
    ORDER BY points DESC, exact_hits DESC, predictions ASC, u.name ASC
    LIMIT ${limit}
  `;

  return rows.map((r, idx) => ({
    rank: idx + 1,
    userId: r.user_id,
    name: r.name,
    points: r.points,
    predictions: r.predictions,
    exactHits: r.exact_hits,
    adjacentHits: r.adjacent_hits,
  }));
}
