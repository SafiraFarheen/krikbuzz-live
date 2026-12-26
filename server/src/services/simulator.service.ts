import type { BallEvent, BallRecord, ExtraType, MatchRecord } from "@krikbuzz/shared";
import { env } from "../config/env.js";
import {
  buildScoreboardSnapshot,
  computeInningsScore,
  type InningsScore,
  type ScoreboardSnapshot,
} from "../domain/cricket.js";
import { prisma } from "../lib/prisma.js";
import { realtimeHub } from "../realtime/hub.js";
import { toBallRecord, toMatchRecord } from "./match.service.js";

const ROSTERS: Record<string, { batters: string[]; bowlers: string[] }> = {
  India: {
    batters: [
      "Rohit Sharma",
      "Yashasvi Jaiswal",
      "Virat Kohli",
      "Suryakumar Yadav",
      "Rishabh Pant",
      "Hardik Pandya",
      "Ravindra Jadeja",
      "Axar Patel",
      "Kuldeep Yadav",
      "Jasprit Bumrah",
      "Arshdeep Singh",
    ],
    bowlers: ["Jasprit Bumrah", "Arshdeep Singh", "Hardik Pandya", "Kuldeep Yadav", "Axar Patel"],
  },
  Australia: {
    batters: [
      "Travis Head",
      "Mitchell Marsh",
      "Steve Smith",
      "Glenn Maxwell",
      "Marcus Stoinis",
      "Josh Inglis",
      "Tim David",
      "Pat Cummins",
      "Mitchell Starc",
      "Adam Zampa",
      "Josh Hazlewood",
    ],
    bowlers: ["Mitchell Starc", "Pat Cummins", "Josh Hazlewood", "Adam Zampa", "Glenn Maxwell"],
  },
  "Mumbai Mavericks": {
    batters: [
      "Ishan Kishan",
      "Rohit Sharma",
      "Tilak Varma",
      "Suryakumar Yadav",
      "Hardik Pandya",
      "Tim David",
      "Nehal Wadhera",
      "Piyush Chawla",
      "Jasprit Bumrah",
      "Gerald Coetzee",
      "Akash Madhwal",
    ],
    bowlers: ["Jasprit Bumrah", "Gerald Coetzee", "Hardik Pandya", "Piyush Chawla", "Akash Madhwal"],
  },
  "Chennai Kings": {
    batters: [
      "Ruturaj Gaikwad",
      "Rachin Ravindra",
      "Ajinkya Rahane",
      "Shivam Dube",
      "Ravindra Jadeja",
      "MS Dhoni",
      "Moeen Ali",
      "Shardul Thakur",
      "Deepak Chahar",
      "Matheesha Pathirana",
      "Tushar Deshpande",
    ],
    bowlers: [
      "Deepak Chahar",
      "Matheesha Pathirana",
      "Ravindra Jadeja",
      "Shardul Thakur",
      "Tushar Deshpande",
    ],
  },
};

const WICKET_TYPES = ["caught", "bowled", "lbw", "caught behind", "run out"] as const;

export type ForcedEvent = "DOT" | "1" | "2" | "3" | "FOUR" | "SIX" | "WICKET" | "WIDE" | "NO_BALL";

export interface SimulatorHooks {
  onBallCommitted?: (ball: BallRecord, snapshot: ScoreboardSnapshot) => void | Promise<void>;
  onOverCompleted?: (
    match: MatchRecord,
    innings: number,
    over: number,
    overRuns: number
  ) => void | Promise<void>;
  onInningsCompleted?: (
    match: MatchRecord,
    inningsScore: InningsScore
  ) => void | Promise<void>;
}

interface DeliveryOutcome {
  event: BallEvent;
  runsBat: number;
  extras: number;
  extraType: ExtraType | null;
  totalRuns: number;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
}

function rollOutcome(forced?: ForcedEvent): DeliveryOutcome {
  if (forced) {
    switch (forced) {
      case "DOT":
        return { event: "DOT", runsBat: 0, extras: 0, extraType: null, totalRuns: 0, isLegal: true, isWicket: false, wicketType: null };
      case "1":
        return { event: "1", runsBat: 1, extras: 0, extraType: null, totalRuns: 1, isLegal: true, isWicket: false, wicketType: null };
      case "2":
        return { event: "2", runsBat: 2, extras: 0, extraType: null, totalRuns: 2, isLegal: true, isWicket: false, wicketType: null };
      case "3":
        return { event: "3", runsBat: 3, extras: 0, extraType: null, totalRuns: 3, isLegal: true, isWicket: false, wicketType: null };
      case "FOUR":
        return { event: "FOUR", runsBat: 4, extras: 0, extraType: null, totalRuns: 4, isLegal: true, isWicket: false, wicketType: null };
      case "SIX":
        return { event: "SIX", runsBat: 6, extras: 0, extraType: null, totalRuns: 6, isLegal: true, isWicket: false, wicketType: null };
      case "WICKET":
        return {
          event: "WICKET",
          runsBat: 0,
          extras: 0,
          extraType: null,
          totalRuns: 0,
          isLegal: true,
          isWicket: true,
          wicketType: WICKET_TYPES[Math.floor(Math.random() * WICKET_TYPES.length)],
        };
      case "WIDE":
        return { event: "WIDE", runsBat: 0, extras: 1, extraType: "wide", totalRuns: 1, isLegal: false, isWicket: false, wicketType: null };
      case "NO_BALL":
        return { event: "NO_BALL", runsBat: 1, extras: 1, extraType: "noball", totalRuns: 2, isLegal: false, isWicket: false, wicketType: null };
    }
  }

  // Weighted T5-style realistic probabilities (lots of action, occasional extras & wickets)
  const r = Math.random();
  if (r < 0.20) return rollOutcome("DOT");
  if (r < 0.48) return rollOutcome("1");
  if (r < 0.60) return rollOutcome("2");
  if (r < 0.63) return rollOutcome("3");
  if (r < 0.77) return rollOutcome("FOUR");
  if (r < 0.86) return rollOutcome("SIX");
  if (r < 0.92) return rollOutcome("WICKET");
  if (r < 0.96) return rollOutcome("WIDE");
  if (r < 0.985) return rollOutcome("NO_BALL");
  return { event: "LEG_BYE", runsBat: 0, extras: 1, extraType: "legbye", totalRuns: 1, isLegal: true, isWicket: false, wicketType: null };
}

function getRoster(team: string): { batters: string[]; bowlers: string[] } {
  return (
    ROSTERS[team] ?? {
      batters: [
        `${team} Opener 1`,
        `${team} Opener 2`,
        `${team} #3`,
        `${team} #4`,
        `${team} #5`,
        `${team} #6`,
        `${team} #7`,
        `${team} #8`,
        `${team} #9`,
        `${team} #10`,
        `${team} #11`,
      ],
      bowlers: [`${team} Pacer 1`, `${team} Pacer 2`, `${team} Spinner 1`, `${team} Allrounder`],
    }
  );
}

/**
 * Reconstructs striker, non-striker, and next batter index deterministically from stored balls.
 * Stateless across restarts & multiple instances!
 */
function deriveCreaseState(inningsBalls: BallRecord[], battingTeam: string) {
  const { batters } = getRoster(battingTeam);
  let striker = batters[0];
  let nonStriker = batters[1];
  let nextIdx = 2;

  for (const ball of inningsBalls) {
    if (ball.isWicket) {
      const incoming = batters[nextIdx] ?? batters[batters.length - 1];
      nextIdx += 1;
      if (ball.dismissedPlayer === nonStriker) {
        nonStriker = incoming;
      } else {
        striker = incoming;
      }
    }

    // Rotate strike on odd runs (excluding wide-only 1)
    if (ball.runsBat % 2 === 1 || (ball.extraType === "legbye" && ball.extras % 2 === 1) || (ball.extraType === "bye" && ball.extras % 2 === 1)) {
      [striker, nonStriker] = [nonStriker, striker];
    }

    // Rotate strike at end of a completed legal over
    if (ball.isLegal && ball.ballInOver === 6) {
      [striker, nonStriker] = [nonStriker, striker];
    }
  }

  return { striker, nonStriker };
}

class MatchSimulator {
  private hooks: SimulatorHooks = {};
  private timer: NodeJS.Timeout | null = null;
  private isTicking = false;
  private demoPauseUntil = 0;

  setHooks(hooks: SimulatorHooks): void {
    this.hooks = hooks;
  }

  start(): void {
    if (!env.SIMULATOR_ENABLED || this.timer) return;
    console.log(`[sim] Always-live demo simulator started (interval=${env.SIMULATOR_INTERVAL_MS}ms)`);
    this.timer = setInterval(() => {
      void this.tickDemo();
    }, env.SIMULATOR_INTERVAL_MS);
    this.timer.unref();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private async tickDemo(): Promise<void> {
    if (this.isTicking) return;
    this.isTicking = true;
    try {
      const now = Date.now();
      if (this.demoPauseUntil > now) return;

      const match = await prisma.match.findUnique({ where: { id: "demo" } });
      if (!match) return;

      if (match.status === "completed") {
        // Loop forever: reset demo match to a fresh cycle while keeping `seq` strictly increasing!
        await this.resetMatchCycle("demo");
        return;
      }

      const result = await this.simulateSingleBall("demo");
      if (result.match.status === "completed") {
        // Brief pause (9s) so fans can read final result + AI summary before next loop
        this.demoPauseUntil = Date.now() + 9_000;
      }
    } catch (err) {
      console.error("[sim] Tick error:", err instanceof Error ? err.message : err);
    } finally {
      this.isTicking = false;
    }
  }

  /**
   * Starts a fresh match cycle for the looping demo while keeping `lastSeq`
   * monotonically increasing forever (so reconnecting clients never see seq reset).
   */
  async resetMatchCycle(matchId: string): Promise<{ match: MatchRecord; scoreboard: ScoreboardSnapshot }> {
    const updated = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM matches WHERE id = ${matchId} FOR UPDATE`;
      const current = await tx.match.findUniqueOrThrow({ where: { id: matchId } });
      return tx.match.update({
        where: { id: matchId },
        data: {
          cycle: current.cycle + 1,
          currentInnings: 1,
          status: "live",
          target: null,
          resultText: null,
        },
      });
    });

    const match = toMatchRecord(updated);
    const scoreboard = buildScoreboardSnapshot(match, []);
    realtimeHub.publish(matchId, {
      type: "match_reset",
      matchId,
      match,
      scoreboard,
    });
    return { match, scoreboard };
  }

  /**
   * Advances `matchId` by one delivery inside a row-locked Postgres transaction.
   * Concurrent timer ticks + admin simulate requests serialize cleanly without duplicate `seq`.
   */
  async simulateSingleBall(
    matchId: string,
    forcedEvent?: ForcedEvent
  ): Promise<{ ball: BallRecord; match: MatchRecord; scoreboard: ScoreboardSnapshot }> {
    let completedOverInfo: { innings: number; over: number; overRuns: number } | null = null;
    let completedInningsScore: InningsScore | null = null;

    const committed = await prisma.$transaction(async (tx) => {
      // Lock the match row to guarantee strictly increasing, gap-free `seq` numbers
      await tx.$queryRaw`SELECT id FROM matches WHERE id = ${matchId} FOR UPDATE`;
      const matchRow = await tx.match.findUnique({ where: { id: matchId } });
      if (!matchRow) {
        throw new Error(`Match "${matchId}" not found`);
      }

      if (matchRow.status === "completed") {
        throw new Error(`Match "${matchId}" is completed. Pass reset: true to start a new cycle.`);
      }

      const activeInnings = matchRow.status === "innings_break" ? 2 : matchRow.currentInnings;
      const battingTeam = activeInnings === 1 ? matchRow.teamA : matchRow.teamB;
      const bowlingTeam = activeInnings === 1 ? matchRow.teamB : matchRow.teamA;

      const existingRows = await tx.ball.findMany({
        where: { matchId, cycle: matchRow.cycle },
        orderBy: { seq: "asc" },
      });
      const cycleBalls = existingRows.map(toBallRecord);
      const inningsBalls = cycleBalls.filter((b) => b.innings === activeInnings);

      const legalBallsSoFar = inningsBalls.filter((b) => b.isLegal).length;
      const overNum = Math.floor(legalBallsSoFar / 6) + 1; // 1-indexed over (1..maxOvers)
      const legalInCurrentOver = legalBallsSoFar % 6;

      const outcome = rollOutcome(forcedEvent);
      const nextSeq = matchRow.lastSeq + 1;
      const ballInOver = outcome.isLegal ? legalInCurrentOver + 1 : legalInCurrentOver;
      const displayOver = overNum - 1;
      const label = outcome.extraType === "wide"
        ? `${displayOver}.${legalInCurrentOver + 1}wd`
        : outcome.extraType === "noball"
          ? `${displayOver}.${legalInCurrentOver + 1}nb`
          : `${displayOver}.${legalInCurrentOver + 1}`;

      const { striker, nonStriker } = deriveCreaseState(inningsBalls, battingTeam);
      const { bowlers } = getRoster(bowlingTeam);
      const bowler = bowlers[(overNum - 1) % bowlers.length];
      const dismissedPlayer = outcome.isWicket
        ? outcome.wicketType === "run out" && Math.random() < 0.3
          ? nonStriker
          : striker
        : null;

      const createdBall = await tx.ball.create({
        data: {
          matchId,
          seq: nextSeq,
          cycle: matchRow.cycle,
          innings: activeInnings,
          overNum,
          ballInOver,
          label,
          batsman: striker,
          nonStriker,
          bowler,
          battingTeam,
          bowlingTeam,
          runsBat: outcome.runsBat,
          extras: outcome.extras,
          extraType: outcome.extraType,
          totalRuns: outcome.totalRuns,
          isLegal: outcome.isLegal,
          isWicket: outcome.isWicket,
          wicketType: outcome.wicketType,
          dismissedPlayer,
          event: outcome.event,
        },
      });

      const ballRecord = toBallRecord(createdBall);
      const allCycleBallsAfter = [...cycleBalls, ballRecord];

      const innScore = computeInningsScore(
        allCycleBallsAfter,
        activeInnings,
        battingTeam,
        bowlingTeam,
        matchRow.maxOvers,
        matchRow.target
      );

      // Detect over completion (exactly 6th legal ball)
      if (outcome.isLegal && ballInOver === 6) {
        completedOverInfo = {
          innings: activeInnings,
          over: overNum,
          overRuns: innScore.overRunsByOver[overNum] ?? 0,
        };
      }

      let nextStatus: MatchRecord["status"] = "live";
      let nextInnings = activeInnings;
      let nextTarget = matchRow.target;
      let nextResultText = matchRow.resultText;

      if (innScore.isComplete) {
        completedInningsScore = innScore;
        if (activeInnings === 1) {
          nextTarget = innScore.runs + 1;
          nextInnings = 2;
          nextStatus = "innings_break";
        } else {
          nextStatus = "completed";
          if (matchRow.target !== null && innScore.runs >= matchRow.target) {
            const wicketsLeft = Math.max(0, 10 - innScore.wickets);
            nextResultText = `${matchRow.teamB} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? "" : "s"}`;
          } else if (matchRow.target !== null && innScore.runs === matchRow.target - 1) {
            nextResultText = "Match tied!";
          } else if (matchRow.target !== null) {
            const margin = matchRow.target - 1 - innScore.runs;
            nextResultText = `${matchRow.teamA} won by ${margin} run${margin === 1 ? "" : "s"}`;
          }
        }
      }

      const updatedMatchRow = await tx.match.update({
        where: { id: matchId },
        data: {
          lastSeq: nextSeq,
          currentInnings: nextInnings,
          status: nextStatus,
          target: nextTarget,
          resultText: nextResultText,
        },
      });

      const matchRecord = toMatchRecord(updatedMatchRow);
      const snapshot = buildScoreboardSnapshot(matchRecord, allCycleBallsAfter);

      return { ball: ballRecord, match: matchRecord, scoreboard: snapshot };
    });

    // Broadcast live ball IMMEDIATELY (never blocked by AI commentary or push!)
    realtimeHub.publish(matchId, {
      type: "ball",
      seq: committed.ball.seq,
      matchId,
      ball: committed.ball,
      scoreboard: committed.scoreboard.summary,
      activeInnings: committed.scoreboard.activeInnings,
      matchStatus: committed.match.status,
      currentInnings: committed.match.currentInnings,
      target: committed.match.target,
      resultText: committed.match.resultText,
    });

    // Fire async non-blocking post-commit hooks (AI commentary, prediction scoring, summaries, push)
    if (this.hooks.onBallCommitted) {
      void Promise.resolve(this.hooks.onBallCommitted(committed.ball, committed.scoreboard)).catch(
        (err) => console.error("[sim] onBallCommitted hook error:", err)
      );
    }

    if (completedOverInfo && this.hooks.onOverCompleted) {
      const ov = completedOverInfo as { innings: number; over: number; overRuns: number };
      void Promise.resolve(
        this.hooks.onOverCompleted(committed.match, ov.innings, ov.over, ov.overRuns)
      ).catch((err) => console.error("[sim] onOverCompleted hook error:", err));
    }

    if (completedInningsScore && this.hooks.onInningsCompleted) {
      void Promise.resolve(
        this.hooks.onInningsCompleted(committed.match, completedInningsScore)
      ).catch((err) => console.error("[sim] onInningsCompleted hook error:", err));
    }

    return committed;
  }
}

export const matchSimulator = new MatchSimulator();
