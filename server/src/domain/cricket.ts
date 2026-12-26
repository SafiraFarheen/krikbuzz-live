import type { BallEvent, BallRecord, MatchRecord } from "@krikbuzz/shared";

export interface BatterStat {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  out: boolean;
  dismissal: string | null;
}

export interface BowlerStat {
  name: string;
  legalBalls: number;
  overs: string;
  runs: number;
  wickets: number;
  wides: number;
  noBalls: number;
  economy: number;
}

export interface RecentBallBadge {
  seq: number;
  label: string;
  event: BallEvent;
  display: string;
  totalRuns: number;
  isWicket: boolean;
  isLegal: boolean;
}

export interface InningsScore {
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: number;
  fours: number;
  sixes: number;
  recentBalls: RecentBallBadge[];
  batters: BatterStat[];
  bowlers: BowlerStat[];
  currentStriker: string | null;
  currentNonStriker: string | null;
  currentBowler: string | null;
  fallOfWickets: Array<{ wicket: number; score: number; over: string; player: string }>;
  isComplete: boolean;
  currentOverRuns: number;
  overRunsByOver: Record<number, number>;
  overCompleteByOver: Record<number, boolean>;
}

export interface ScoreboardSummary {
  runs: number;
  wickets: number;
  overs: string;
  legalBalls: number;
  runRate: number;
  requiredRuns: number | null;
  requiredRunRate: number | null;
  ballsRemaining: number;
  openPredictionInnings: number | null;
  openPredictionOver: number | null;
}

export interface ScoreboardSnapshot {
  match: MatchRecord;
  innings: InningsScore[];
  activeInnings: InningsScore;
  summary: ScoreboardSummary;
}

export interface InningsSummaryLite {
  innings: number;
  headline: string;
  highlights: string[];
}

export interface MatchFacts {
  matchId: string;
  title: string;
  venue: string;
  format: string;
  maxOvers: number;
  status: MatchRecord["status"];
  currentInnings: number;
  target: number | null;
  resultText: string | null;
  totalDeliveriesStored: number;
  innings: Array<{
    innings: number;
    battingTeam: string;
    bowlingTeam: string;
    score: string;
    runs: number;
    wickets: number;
    overs: string;
    legalBalls: number;
    runRate: number;
    extras: number;
    fours: number;
    sixes: number;
    overBreakdown: Record<string, number>;
    fallOfWickets: Array<{ wicket: number; score: number; over: string; player: string }>;
    batters: BatterStat[];
    bowlers: BowlerStat[];
  }>;
  topScorer: {
    name: string;
    team: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
    strikeRate: number;
  } | null;
  topWicketTaker: {
    name: string;
    team: string;
    wickets: number;
    runs: number;
    overs: string;
    economy: number;
  } | null;
  totalFours: number;
  totalSixes: number;
  totalExtras: number;
  lastFiveBalls: Array<{
    seq: number;
    innings: number;
    label: string;
    batsman: string;
    bowler: string;
    event: BallEvent;
    totalRuns: number;
    isWicket: boolean;
  }>;
  inningsSummaries: InningsSummaryLite[];
}

/** Converts legal balls count into standard cricket overs notation (e.g. 14 -> "2.2"). */
export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInCurrent = safeBalls % 6;
  return `${completedOvers}.${ballsInCurrent}`;
}

/** Computes run rate rounded to 2 decimal places (`0` if no legal balls bowled yet). */
export function calcRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function ballDisplayBadge(ball: BallRecord): string {
  if (ball.isWicket) return "W";
  if (ball.extraType === "wide") return ball.totalRuns > 1 ? `${ball.totalRuns}wd` : "WD";
  if (ball.extraType === "noball") return ball.totalRuns > 1 ? `${ball.totalRuns}nb` : "NB";
  if (ball.extraType === "bye") return `${ball.totalRuns}b`;
  if (ball.extraType === "legbye") return `${ball.totalRuns}lb`;
  return String(ball.runsBat);
}

/**
 * Pure cricket scorecard reducer:
 * - Wides do NOT count as legal balls or balls faced by the batter.
 * - No-balls do NOT count as legal balls, but DO count as balls faced.
 * - Byes & leg-byes ARE legal balls and balls faced, but are NOT charged to the bowler.
 * - Run-outs do NOT credit a wicket to the bowler.
 */
export function computeInningsScore(
  allCycleBalls: BallRecord[],
  innings: number,
  battingTeam: string,
  bowlingTeam: string,
  maxOvers: number,
  target: number | null
): InningsScore {
  const balls = allCycleBalls
    .filter((b) => b.innings === innings)
    .sort((a, b) => a.seq - b.seq);

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let extras = 0;
  let fours = 0;
  let sixes = 0;

  const batterMap = new Map<string, BatterStat>();
  const bowlerMap = new Map<string, BowlerStat>();
  const fallOfWickets: InningsScore["fallOfWickets"] = [];
  const overRunsByOver: Record<number, number> = {};
  const overLegalCountByOver: Record<number, number> = {};

  function getBatter(name: string): BatterStat {
    let b = batterMap.get(name);
    if (!b) {
      b = {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        out: false,
        dismissal: null,
      };
      batterMap.set(name, b);
    }
    return b;
  }

  function getBowler(name: string): BowlerStat {
    let bw = bowlerMap.get(name);
    if (!bw) {
      bw = {
        name,
        legalBalls: 0,
        overs: "0.0",
        runs: 0,
        wickets: 0,
        wides: 0,
        noBalls: 0,
        economy: 0,
      };
      bowlerMap.set(name, bw);
    }
    return bw;
  }

  for (const ball of balls) {
    runs += ball.totalRuns;
    extras += ball.extras;
    if (ball.isLegal) legalBalls += 1;

    overRunsByOver[ball.over] = (overRunsByOver[ball.over] ?? 0) + ball.totalRuns;
    if (ball.isLegal) {
      overLegalCountByOver[ball.over] = (overLegalCountByOver[ball.over] ?? 0) + 1;
    }

    const batter = getBatter(ball.batsman);
    getBatter(ball.nonStriker);
    const bowler = getBowler(ball.bowler);

    batter.runs += ball.runsBat;
    if (ball.extraType !== "wide") {
      batter.balls += 1;
    }
    if (ball.runsBat === 4) {
      batter.fours += 1;
      fours += 1;
    } else if (ball.runsBat === 6) {
      batter.sixes += 1;
      sixes += 1;
    }
    batter.strikeRate =
      batter.balls > 0 ? Number(((batter.runs * 100) / batter.balls).toFixed(1)) : 0;

    if (ball.extraType !== "bye" && ball.extraType !== "legbye") {
      bowler.runs += ball.totalRuns;
    }
    if (ball.extraType === "wide") bowler.wides += 1;
    if (ball.extraType === "noball") bowler.noBalls += 1;
    if (ball.isLegal) bowler.legalBalls += 1;
    bowler.overs = formatOvers(bowler.legalBalls);
    bowler.economy = calcRunRate(bowler.runs, bowler.legalBalls);

    if (ball.isWicket) {
      wickets += 1;
      const dismissedName = ball.dismissedPlayer || ball.batsman;
      const dismissed = getBatter(dismissedName);
      dismissed.out = true;
      dismissed.dismissal =
        ball.wicketType === "run out"
          ? "run out"
          : `${ball.wicketType || "out"} b ${ball.bowler}`;
      if (ball.wicketType !== "run out") {
        bowler.wickets += 1;
      }
      fallOfWickets.push({
        wicket: wickets,
        score: runs,
        over: formatOvers(legalBalls),
        player: dismissedName,
      });
    }
  }

  const overCompleteByOver: Record<number, boolean> = {};
  for (const [ovStr, count] of Object.entries(overLegalCountByOver)) {
    overCompleteByOver[Number(ovStr)] = count >= 6;
  }

  const lastBall = balls[balls.length - 1] ?? null;
  const activeOver = lastBall
    ? overCompleteByOver[lastBall.over]
      ? lastBall.over + 1
      : lastBall.over
    : 1;
  const currentOverRuns = overRunsByOver[activeOver] ?? 0;

  const isComplete =
    wickets >= 10 ||
    legalBalls >= maxOvers * 6 ||
    (innings === 2 && target !== null && runs >= target);

  const notOutBatters = [...batterMap.values()].filter((b) => !b.out);

  return {
    innings,
    battingTeam,
    bowlingTeam,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calcRunRate(runs, legalBalls),
    extras,
    fours,
    sixes,
    recentBalls: balls.slice(-12).map((b) => ({
      seq: b.seq,
      label: b.label,
      event: b.event,
      display: ballDisplayBadge(b),
      totalRuns: b.totalRuns,
      isWicket: b.isWicket,
      isLegal: b.isLegal,
    })),
    batters: [...batterMap.values()],
    bowlers: [...bowlerMap.values()],
    currentStriker: notOutBatters[0]?.name ?? lastBall?.batsman ?? null,
    currentNonStriker: notOutBatters[1]?.name ?? lastBall?.nonStriker ?? null,
    currentBowler: lastBall?.bowler ?? null,
    fallOfWickets,
    isComplete,
    currentOverRuns,
    overRunsByOver,
    overCompleteByOver,
  };
}

/**
 * Returns the next over currently open for predictions (1-indexed).
 * An over is LOCKED the moment its first delivery (including a wide or no-ball) is recorded.
 */
export function getOpenPredictionWindow(
  match: MatchRecord,
  cycleBalls: BallRecord[]
): { innings: number; over: number } | null {
  if (match.status === "completed") return null;
  if (match.status === "innings_break") return { innings: 2, over: 1 };

  let maxStartedOver = 0;
  for (const ball of cycleBalls) {
    if (ball.innings === match.currentInnings && ball.over > maxStartedOver) {
      maxStartedOver = ball.over;
    }
  }

  const nextOver = maxStartedOver + 1;
  if (nextOver <= match.maxOvers) {
    return { innings: match.currentInnings, over: nextOver };
  }

  if (match.currentInnings === 1) {
    return { innings: 2, over: 1 };
  }

  return null;
}

export function buildScoreboardSnapshot(
  match: MatchRecord,
  cycleBalls: BallRecord[]
): ScoreboardSnapshot {
  const inn1 = computeInningsScore(
    cycleBalls,
    1,
    match.teamA,
    match.teamB,
    match.maxOvers,
    null
  );
  const inn2 = computeInningsScore(
    cycleBalls,
    2,
    match.teamB,
    match.teamA,
    match.maxOvers,
    match.target
  );

  const inningsList =
    match.currentInnings === 2 || inn2.recentBalls.length > 0 ? [inn1, inn2] : [inn1];
  const activeInnings = match.currentInnings === 2 ? inn2 : inn1;

  const maxLegalBalls = match.maxOvers * 6;
  const ballsRemaining = Math.max(0, maxLegalBalls - activeInnings.legalBalls);
  const requiredRuns =
    match.currentInnings === 2 && match.target !== null
      ? Math.max(0, match.target - activeInnings.runs)
      : null;
  const requiredRunRate =
    requiredRuns !== null && ballsRemaining > 0
      ? Number(((requiredRuns * 6) / ballsRemaining).toFixed(2))
      : null;

  const openWindow = getOpenPredictionWindow(match, cycleBalls);

  return {
    match,
    innings: inningsList,
    activeInnings,
    summary: {
      runs: activeInnings.runs,
      wickets: activeInnings.wickets,
      overs: activeInnings.overs,
      legalBalls: activeInnings.legalBalls,
      runRate: activeInnings.runRate,
      requiredRuns,
      requiredRunRate,
      ballsRemaining,
      openPredictionInnings: openWindow?.innings ?? null,
      openPredictionOver: openWindow?.over ?? null,
    },
  };
}

/**
 * Builds the deterministic JSON fact sheet used as the sole source of truth
 * for "Ask the match" (M6b) so the LLM never has to guess or compute stats.
 */
export function buildMatchFacts(
  snapshot: ScoreboardSnapshot,
  cycleBalls: BallRecord[],
  inningsSummaries: InningsSummaryLite[] = []
): MatchFacts {
  const allBatters: Array<BatterStat & { team: string }> = [];
  const allBowlers: Array<BowlerStat & { team: string }> = [];
  let totalFours = 0;
  let totalSixes = 0;
  let totalExtras = 0;

  for (const inn of snapshot.innings) {
    totalFours += inn.fours;
    totalSixes += inn.sixes;
    totalExtras += inn.extras;
    for (const b of inn.batters) allBatters.push({ ...b, team: inn.battingTeam });
    for (const bw of inn.bowlers) allBowlers.push({ ...bw, team: inn.bowlingTeam });
  }

  allBatters.sort((a, b) => b.runs - a.runs || a.balls - b.balls);
  allBowlers.sort((a, b) => b.wickets - a.wickets || a.runs - b.runs);

  const topBatter = allBatters[0] ?? null;
  const topBowler = allBowlers[0] ?? null;

  return {
    matchId: snapshot.match.id,
    title: snapshot.match.title,
    venue: snapshot.match.venue,
    format: snapshot.match.format,
    maxOvers: snapshot.match.maxOvers,
    status: snapshot.match.status,
    currentInnings: snapshot.match.currentInnings,
    target: snapshot.match.target,
    resultText: snapshot.match.resultText,
    totalDeliveriesStored: cycleBalls.length,
    innings: snapshot.innings.map((inn) => ({
      innings: inn.innings,
      battingTeam: inn.battingTeam,
      bowlingTeam: inn.bowlingTeam,
      score: `${inn.runs}/${inn.wickets}`,
      runs: inn.runs,
      wickets: inn.wickets,
      overs: inn.overs,
      legalBalls: inn.legalBalls,
      runRate: inn.runRate,
      extras: inn.extras,
      fours: inn.fours,
      sixes: inn.sixes,
      overBreakdown: Object.fromEntries(
        Object.entries(inn.overRunsByOver).map(([ov, r]) => [`over_${ov}`, r])
      ),
      fallOfWickets: inn.fallOfWickets,
      batters: inn.batters,
      bowlers: inn.bowlers,
    })),
    topScorer: topBatter
      ? {
          name: topBatter.name,
          team: topBatter.team,
          runs: topBatter.runs,
          balls: topBatter.balls,
          fours: topBatter.fours,
          sixes: topBatter.sixes,
          strikeRate: topBatter.strikeRate,
        }
      : null,
    topWicketTaker: topBowler
      ? {
          name: topBowler.name,
          team: topBowler.team,
          wickets: topBowler.wickets,
          runs: topBowler.runs,
          overs: topBowler.overs,
          economy: topBowler.economy,
        }
      : null,
    totalFours,
    totalSixes,
    totalExtras,
    lastFiveBalls: cycleBalls.slice(-5).map((b) => ({
      seq: b.seq,
      innings: b.innings,
      label: b.label,
      batsman: b.batsman,
      bowler: b.bowler,
      event: b.event,
      totalRuns: b.totalRuns,
      isWicket: b.isWicket,
    })),
    inningsSummaries,
  };
}
