import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { MatchFacts } from "../../src/domain/cricket.js";
import {
  deterministicAnswer,
  hasUnverifiedNumbers,
  isUnanswerableQuestion,
  localModerationCheck,
} from "../../src/domain/guardrails.js";

const sampleFacts: MatchFacts = {
  matchId: "demo",
  title: "India vs Australia",
  venue: "Wankhede Stadium, Mumbai",
  format: "T5 Live",
  maxOvers: 5,
  status: "live",
  currentInnings: 1,
  target: null,
  resultText: null,
  totalDeliveriesStored: 6,
  innings: [
    {
      innings: 1,
      battingTeam: "India",
      bowlingTeam: "Australia",
      score: "18/1",
      runs: 18,
      wickets: 1,
      overs: "1.0",
      legalBalls: 6,
      runRate: 18,
      extras: 0,
      fours: 1,
      sixes: 2,
      overBreakdown: { over_1: 18 },
      fallOfWickets: [{ wicket: 1, score: 18, over: "1.0", player: "Rohit Sharma" }],
      batters: [
        { name: "Rohit Sharma", runs: 16, balls: 4, fours: 1, sixes: 2, strikeRate: 400, out: true, dismissal: "caught b Pat Cummins" },
        { name: "Virat Kohli", runs: 2, balls: 2, fours: 0, sixes: 0, strikeRate: 100, out: false, dismissal: null },
      ],
      bowlers: [
        { name: "Pat Cummins", legalBalls: 6, overs: "1.0", runs: 18, wickets: 1, wides: 0, noBalls: 0, economy: 18 },
      ],
    },
  ],
  topScorer: { name: "Rohit Sharma", team: "India", runs: 16, balls: 4, fours: 1, sixes: 2, strikeRate: 400 },
  topWicketTaker: { name: "Pat Cummins", team: "Australia", wickets: 1, runs: 18, overs: "1.0", economy: 18 },
  totalFours: 1,
  totalSixes: 2,
  totalExtras: 0,
  lastFiveBalls: [],
  inningsSummaries: [],
};

describe("AI guardrails and moderation", () => {
  it("blocks abusive chat messages including leetspeak obfuscation", () => {
    assert.equal(localModerationCheck("What a massive six by Rohit!").allowed, true);
    assert.equal(localModerationCheck("You are a complete idiot").allowed, false);
    assert.equal(localModerationCheck("shut up 1d10t").allowed, false);
    assert.equal(localModerationCheck("go die loser").allowed, false);
  });

  it("identifies out-of-scope questions that match data cannot answer", () => {
    assert.equal(isUnanswerableQuestion("What is the weather forecast?"), true);
    assert.equal(isUnanswerableQuestion("Who won the toss today?"), true);
    assert.equal(isUnanswerableQuestion("Who won IPL 2023?"), true);
    assert.equal(isUnanswerableQuestion("Who is the top scorer?"), false);
  });

  it("catches hallucinated numbers not present in MatchFacts", () => {
    assert.equal(hasUnverifiedNumbers("Rohit Sharma scored 16 runs off 4 balls with 2 sixes.", sampleFacts), false);
    assert.equal(hasUnverifiedNumbers("Rohit Sharma scored 87 runs off 42 balls!", sampleFacts), true);
  });

  it("answers grounded stats exactly and refuses unknown topics", () => {
    const top = deterministicAnswer("Who is the top scorer?", sampleFacts);
    assert.match(top, /Rohit Sharma/);
    assert.match(top, /16 runs/);

    const wkts = deterministicAnswer("Who has the most wickets?", sampleFacts);
    assert.match(wkts, /Pat Cummins/);
    assert.match(wkts, /1 wicket/);

    const weather = deterministicAnswer("Is it going to rain?", sampleFacts);
    assert.match(weather, /only answer questions from the stored ball-by-ball data/i);
  });
});
