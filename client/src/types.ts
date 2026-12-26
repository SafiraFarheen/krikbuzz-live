import type {
  BallEvent,
  BallRecord,
  ChatMessageDTO,
  LeaderboardEntry,
  MatchRecord,
  PredictionBucket,
  PublicUser,
} from "@krikbuzz/shared";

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

export interface MatchSnapshotResponse {
  match: MatchRecord;
  innings: InningsScore[];
  activeInnings: InningsScore;
  summary: ScoreboardSummary;
}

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

export interface InningsSummaryDTO {
  id?: string;
  matchId: string;
  cycle: number;
  innings: number;
  battingTeam: string;
  scoreSummary: string;
  headline: string;
  highlights: string[];
  source: "gemini" | "template";
  createdAt: string;
}

export interface MatchListItem extends MatchRecord {
  summary: ScoreboardSummary;
}

export interface RealCricketMatch {
  id: string;
  name: string;
  matchType: string;
  status: string;
  venue: string;
  dateTimeGMT: string;
  teams: string[];
  teamInfo: Array<{ name: string; shortname: string; img?: string }>;
  score: Array<{ inning: string; runs: number; wickets: number; overs: number }>;
  matchStarted: boolean;
  matchEnded: boolean;
  state: "live" | "upcoming" | "completed";
}

export interface RealScoresResponse {
  enabled: boolean;
  source: "cricketdata.org" | "unconfigured";
  cached: boolean;
  stale: boolean;
  fetchedAt: string | null;
  ttlSeconds: number;
  matches: RealCricketMatch[];
  error?: string;
}

export type ConnectionState = "connecting" | "live" | "reconnecting" | "offline";

export type {
  BallEvent,
  BallRecord,
  ChatMessageDTO,
  LeaderboardEntry,
  MatchRecord,
  PredictionBucket,
  PublicUser,
};
