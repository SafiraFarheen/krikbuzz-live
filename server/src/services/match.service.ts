import type { Ball as PrismaBall, Match as PrismaMatch } from "@prisma/client";
import type { BallEvent, BallRecord, MatchRecord } from "@krikbuzz/shared";
import { prisma } from "../lib/prisma.js";
import { buildScoreboardSnapshot, type ScoreboardSnapshot } from "../domain/cricket.js";

export function toMatchRecord(row: PrismaMatch): MatchRecord {
  return {
    id: row.id,
    title: row.title,
    teamA: row.teamA,
    teamB: row.teamB,
    teamAShort: row.teamAShort,
    teamBShort: row.teamBShort,
    format: row.format,
    maxOvers: row.maxOvers,
    venue: row.venue,
    status: row.status,
    currentInnings: row.currentInnings,
    target: row.target,
    cycle: row.cycle,
    lastSeq: row.lastSeq,
    resultText: row.resultText,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toBallRecord(row: PrismaBall): BallRecord {
  return {
    id: row.id.toString(),
    matchId: row.matchId,
    seq: row.seq,
    cycle: row.cycle,
    innings: row.innings,
    over: row.overNum,
    ballInOver: row.ballInOver,
    label: row.label,
    batsman: row.batsman,
    nonStriker: row.nonStriker,
    bowler: row.bowler,
    battingTeam: row.battingTeam,
    bowlingTeam: row.bowlingTeam,
    runsBat: row.runsBat,
    extras: row.extras,
    extraType: row.extraType,
    totalRuns: row.totalRuns,
    isLegal: row.isLegal,
    isWicket: row.isWicket,
    wicketType: row.wicketType,
    dismissedPlayer: row.dismissedPlayer,
    event: row.event as BallEvent,
    commentary: row.commentary,
    commentarySource: row.commentarySource,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listMatchesWithSummary(): Promise<Array<MatchRecord & { summary: ScoreboardSnapshot["summary"] }>> {
  const matches = await prisma.match.findMany({
    orderBy: { createdAt: "asc" },
  });

  const results = await Promise.all(
    matches.map(async (m) => {
      const cycleBalls = await getCycleBalls(m.id, m.cycle);
      const record = toMatchRecord(m);
      const snapshot = buildScoreboardSnapshot(record, cycleBalls);
      return { ...record, summary: snapshot.summary };
    })
  );

  return results;
}

export async function getMatchById(matchId: string): Promise<MatchRecord | null> {
  const row = await prisma.match.findUnique({ where: { id: matchId } });
  return row ? toMatchRecord(row) : null;
}

export async function getCycleBalls(matchId: string, cycle: number): Promise<BallRecord[]> {
  const rows = await prisma.ball.findMany({
    where: { matchId, cycle },
    orderBy: { seq: "asc" },
  });
  return rows.map(toBallRecord);
}

/**
 * Returns every ball strictly after `sinceSeq` in ascending `seq` order.
 * Powers both `GET /api/matches/:id/balls?since=<seq>` and WS reconnect replay.
 */
export async function getBallsSince(
  matchId: string,
  sinceSeq: number,
  limit = 1000
): Promise<BallRecord[]> {
  const safeSince = Math.max(0, Math.floor(sinceSeq));
  const safeLimit = Math.min(2000, Math.max(1, limit));

  const rows = await prisma.ball.findMany({
    where: {
      matchId,
      seq: { gt: safeSince },
    },
    orderBy: { seq: "asc" },
    take: safeLimit,
  });

  return rows.map(toBallRecord);
}

export async function getMatchSnapshot(matchId: string): Promise<{
  match: MatchRecord;
  scoreboard: ScoreboardSnapshot;
  balls: BallRecord[];
} | null> {
  const match = await getMatchById(matchId);
  if (!match) return null;

  const balls = await getCycleBalls(match.id, match.cycle);
  const scoreboard = buildScoreboardSnapshot(match, balls);
  return { match, scoreboard, balls };
}
