import {
  askMatchQuestion,
  generateBallCommentary,
  generateInningsSummary,
  isGeminiEnabled,
  moderateChatMessage,
} from "../../src/services/ai.service.js";
import type { BallRecord } from "@krikbuzz/shared";
import type { InningsScore, MatchFacts } from "../../src/domain/cricket.js";

const sampleBall: BallRecord = {
  matchId: "demo",
  seq: 1,
  cycle: 1,
  innings: 1,
  over: 1,
  ballInOver: 1,
  label: "0.1",
  batsman: "Rohit Sharma",
  nonStriker: "Yashasvi Jaiswal",
  bowler: "Mitchell Starc",
  battingTeam: "India",
  bowlingTeam: "Australia",
  runsBat: 6,
  extras: 0,
  extraType: null,
  totalRuns: 6,
  isLegal: true,
  isWicket: false,
  wicketType: null,
  dismissedPlayer: null,
  event: "SIX",
  commentary: null,
  commentarySource: null,
  createdAt: new Date().toISOString(),
};

const sampleInn: InningsScore = {
  innings: 1,
  battingTeam: "India",
  bowlingTeam: "Australia",
  runs: 54,
  wickets: 2,
  legalBalls: 30,
  overs: "5.0",
  runRate: 10.8,
  extras: 3,
  fours: 4,
  sixes: 3,
  recentBalls: [],
  batters: [
    { name: "Rohit Sharma", runs: 28, balls: 12, fours: 2, sixes: 2, strikeRate: 233.3, out: true, dismissal: "caught b Pat Cummins" },
    { name: "Virat Kohli", runs: 19, balls: 13, fours: 2, sixes: 1, strikeRate: 146.2, out: false, dismissal: null },
  ],
  bowlers: [
    { name: "Pat Cummins", legalBalls: 12, overs: "2.0", runs: 18, wickets: 2, wides: 1, noBalls: 0, economy: 9 },
  ],
  currentStriker: "Virat Kohli",
  currentNonStriker: "Suryakumar Yadav",
  currentBowler: "Pat Cummins",
  fallOfWickets: [{ wicket: 1, score: 31, over: "2.4", player: "Rohit Sharma" }],
  isComplete: true,
  currentOverRuns: 0,
  overRunsByOver: { 1: 12, 2: 9, 3: 10, 4: 11, 5: 12 },
  overCompleteByOver: { 1: true, 2: true, 3: true, 4: true, 5: true },
};

const sampleFacts: MatchFacts = {
  matchId: "demo",
  title: "India vs Australia",
  venue: "Wankhede Stadium, Mumbai",
  format: "T5 Live",
  maxOvers: 5,
  status: "innings_break",
  currentInnings: 2,
  target: 55,
  resultText: null,
  totalDeliveriesStored: 30,
  innings: [
    {
      innings: 1,
      battingTeam: "India",
      bowlingTeam: "Australia",
      score: "54/2",
      runs: 54,
      wickets: 2,
      overs: "5.0",
      legalBalls: 30,
      runRate: 10.8,
      extras: 3,
      fours: 4,
      sixes: 3,
      overBreakdown: { over_1: 12, over_2: 9, over_3: 10, over_4: 11, over_5: 12 },
      fallOfWickets: sampleInn.fallOfWickets,
      batters: sampleInn.batters,
      bowlers: sampleInn.bowlers,
    },
  ],
  topScorer: { name: "Rohit Sharma", team: "India", runs: 28, balls: 12, fours: 2, sixes: 2, strikeRate: 233.3 },
  topWicketTaker: { name: "Pat Cummins", team: "Australia", wickets: 2, runs: 18, overs: "2.0", economy: 9 },
  totalFours: 4,
  totalSixes: 3,
  totalExtras: 3,
  lastFiveBalls: [],
  inningsSummaries: [],
};

async function run(): Promise<void> {
  console.log("Gemini enabled:", isGeminiEnabled());
  const [comm, modClean, modSubtle, askTop, askWeather, summary] = await Promise.all([
    generateBallCommentary(sampleBall),
    moderateChatMessage("What a magnificent cover drive by Kohli!"),
    moderateChatMessage("you are absolutely pathetic and useless, leave the stadium forever"),
    askMatchQuestion("Who is the top scorer and what was their strike rate?", sampleFacts),
    askMatchQuestion("What is the weather forecast?", sampleFacts),
    generateInningsSummary("demo", 1, sampleInn),
  ]);

  console.log(JSON.stringify({ comm, modClean, modSubtle, askTop, askWeather, summary }, null, 2));
}

run().catch((err) => {
  console.error("GEMINI SMOKE TEST FAILED:", err);
  process.exit(1);
});
