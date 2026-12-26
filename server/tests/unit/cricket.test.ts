import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { BallRecord, MatchRecord } from "@krikbuzz/shared";
import {
  buildMatchFacts,
  buildScoreboardSnapshot,
  calcRunRate,
  computeInningsScore,
  formatOvers,
  getOpenPredictionWindow,
} from "../../src/domain/cricket.js";

const sampleMatch: MatchRecord = {
  id: "demo",
  title: "India vs Australia · Turbo T5 Live",
  teamA: "India",
  teamB: "Australia",
  teamAShort: "IND",
  teamBShort: "AUS",
  format: "T5 Live",
  maxOvers: 5,
  venue: "Wankhede Stadium, Mumbai",
  status: "live",
  currentInnings: 1,
  target: null,
  cycle: 1,
  lastSeq: 0,
  resultText: null,
  createdAt: "2026-12-23T00:00:00.000Z",
};

function makeBall(overrides: Partial<BallRecord> & { seq: number }): BallRecord {
  return {
    matchId: "demo",
    cycle: 1,
    innings: 1,
    over: 1,
    ballInOver: 1,
    label: "0.1",
    batsman: "Rohit Sharma",
    nonStriker: "Virat Kohli",
    bowler: "Pat Cummins",
    battingTeam: "India",
    bowlingTeam: "Australia",
    runsBat: 0,
    extras: 0,
    extraType: null,
    totalRuns: 0,
    isLegal: true,
    isWicket: false,
    wicketType: null,
    dismissedPlayer: null,
    event: "DOT",
    commentary: null,
    commentarySource: null,
    createdAt: "2026-12-23T00:00:00.000Z",
    ...overrides,
  };
}

describe("cricket domain engine", () => {
  it("formats overs from legal balls accurately", () => {
    assert.equal(formatOvers(0), "0.0");
    assert.equal(formatOvers(1), "0.1");
    assert.equal(formatOvers(5), "0.5");
    assert.equal(formatOvers(6), "1.0");
    assert.equal(formatOvers(14), "2.2");
    assert.equal(formatOvers(30), "5.0");
  });

  it("calculates run rate safely including zero legal balls", () => {
    assert.equal(calcRunRate(0, 0), 0);
    assert.equal(calcRunRate(1, 0), 0);
    assert.equal(calcRunRate(12, 6), 12);
    assert.equal(calcRunRate(10, 4), 15);
    assert.equal(calcRunRate(15, 7), 12.86);
  });

  it("excludes wides and no-balls from legal balls and overs", () => {
    const balls: BallRecord[] = [
      makeBall({ seq: 1, over: 1, ballInOver: 1, label: "0.1", runsBat: 4, totalRuns: 4, event: "FOUR" }),
      makeBall({
        seq: 2,
        over: 1,
        ballInOver: 1,
        label: "0.1wd",
        extras: 1,
        extraType: "wide",
        totalRuns: 1,
        isLegal: false,
        event: "WIDE",
      }),
      makeBall({
        seq: 3,
        over: 1,
        ballInOver: 1,
        label: "0.1nb",
        runsBat: 2,
        extras: 1,
        extraType: "noball",
        totalRuns: 3,
        isLegal: false,
        event: "NO_BALL",
      }),
      makeBall({
        seq: 4,
        over: 1,
        ballInOver: 2,
        label: "0.2",
        extras: 2,
        extraType: "legbye",
        totalRuns: 2,
        isLegal: true,
        event: "LEG_BYE",
      }),
    ];

    const inn = computeInningsScore(balls, 1, "India", "Australia", 5, null);
    assert.equal(inn.runs, 10);
    assert.equal(inn.extras, 4);
    assert.equal(inn.legalBalls, 2);
    assert.equal(inn.overs, "0.2");
    assert.equal(inn.runRate, 30);

    // Batter faced FOUR + NB + LB (3 balls, wide NOT counted)
    const rohit = inn.batters.find((b) => b.name === "Rohit Sharma")!;
    assert.equal(rohit.runs, 6);
    assert.equal(rohit.balls, 3);
    assert.equal(rohit.fours, 1);

    // Bowler charged FOUR + WD + NB (8 runs); leg-byes NOT charged to bowler
    const cummins = inn.bowlers.find((bw) => bw.name === "Pat Cummins")!;
    assert.equal(cummins.runs, 8);
    assert.equal(cummins.legalBalls, 2);
    assert.equal(cummins.wides, 1);
    assert.equal(cummins.noBalls, 1);
  });

  it("handles wickets and does not credit run-outs to the bowler", () => {
    const balls: BallRecord[] = [
      makeBall({
        seq: 1,
        isWicket: true,
        wicketType: "caught",
        dismissedPlayer: "Rohit Sharma",
        event: "WICKET",
      }),
      makeBall({
        seq: 2,
        ballInOver: 2,
        label: "0.2",
        batsman: "Suryakumar Yadav",
        isWicket: true,
        wicketType: "run out",
        dismissedPlayer: "Virat Kohli",
        event: "WICKET",
      }),
    ];

    const inn = computeInningsScore(balls, 1, "India", "Australia", 5, null);
    assert.equal(inn.wickets, 2);
    assert.equal(inn.fallOfWickets.length, 2);
    assert.equal(inn.fallOfWickets[1].player, "Virat Kohli");
    assert.equal(inn.bowlers[0].wickets, 1);
  });

  it("locks an over for predictions as soon as its first ball (even a wide) is bowled", () => {
    assert.deepEqual(getOpenPredictionWindow(sampleMatch, []), { innings: 1, over: 1 });

    const firstWide = [
      makeBall({ seq: 1, over: 1, isLegal: false, extraType: "wide", extras: 1, totalRuns: 1, event: "WIDE" }),
    ];
    assert.deepEqual(getOpenPredictionWindow(sampleMatch, firstWide), { innings: 1, over: 2 });

    const lastOverStarted = [makeBall({ seq: 2, over: 5, ballInOver: 1 })];
    assert.deepEqual(getOpenPredictionWindow(sampleMatch, lastOverStarted), { innings: 2, over: 1 });

    const completedMatch: MatchRecord = { ...sampleMatch, status: "completed" };
    assert.equal(getOpenPredictionWindow(completedMatch, []), null);
  });

  it("builds accurate grounded MatchFacts and chase summary", () => {
    const chaseMatch: MatchRecord = { ...sampleMatch, currentInnings: 2, target: 40 };
    const balls: BallRecord[] = [
      makeBall({ seq: 1, innings: 1, over: 1, runsBat: 6, totalRuns: 6, event: "SIX" }),
      makeBall({
        seq: 2,
        innings: 2,
        over: 1,
        battingTeam: "Australia",
        bowlingTeam: "India",
        batsman: "Travis Head",
        nonStriker: "Mitchell Marsh",
        bowler: "Jasprit Bumrah",
        runsBat: 4,
        totalRuns: 4,
        event: "FOUR",
      }),
    ];

    const snapshot = buildScoreboardSnapshot(chaseMatch, balls);
    assert.equal(snapshot.summary.requiredRuns, 36);
    assert.equal(snapshot.summary.ballsRemaining, 29);

    const facts = buildMatchFacts(snapshot, balls);
    assert.equal(facts.topScorer?.name, "Rohit Sharma");
    assert.equal(facts.topScorer?.runs, 6);
    assert.equal(facts.totalSixes, 1);
    assert.equal(facts.totalFours, 1);
  });
});
