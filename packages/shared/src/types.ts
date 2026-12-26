import type { MatchStatus, PredictionBucket, UserRole } from "./constants.js";

export interface PublicUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  createdAt?: string;
}

export type ExtraType = "wide" | "noball" | "bye" | "legbye";

export type BallEvent =
  | "DOT"
  | "1"
  | "2"
  | "3"
  | "FOUR"
  | "SIX"
  | "WICKET"
  | "WIDE"
  | "NO_BALL"
  | "BYE"
  | "LEG_BYE";

export interface BallRecord {
  id?: string;
  matchId: string;
  seq: number;
  cycle: number;
  innings: number;
  over: number; // 1-indexed over number (1..maxOvers)
  ballInOver: number; // 1..6 legal ball number (0 if extra before first legal ball)
  label: string; // e.g. "0.1", "0.2wd", "1.6"
  batsman: string;
  nonStriker: string;
  bowler: string;
  battingTeam: string;
  bowlingTeam: string;
  runsBat: number;
  extras: number;
  extraType: ExtraType | null;
  totalRuns: number;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  dismissedPlayer: string | null;
  event: BallEvent;
  commentary: string | null;
  commentarySource: "gemini" | "template" | null;
  createdAt: string;
}

export interface MatchRecord {
  id: string;
  title: string;
  teamA: string;
  teamB: string;
  teamAShort: string;
  teamBShort: string;
  format: string;
  maxOvers: number;
  venue: string;
  status: MatchStatus;
  currentInnings: number;
  target: number | null;
  cycle: number;
  lastSeq: number;
  resultText: string | null;
  createdAt: string;
}

export interface ChatMessageDTO {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  text: string;
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  points: number;
  predictions: number;
  exactHits: number;
  adjacentHits: number;
}

export interface HealthResponse {
  status: "ok" | "error";
  db: "connected" | "disconnected";
  instanceId: string;
  uptimeSeconds: number;
}

export type PredictionPayload = {
  innings: number;
  over: number;
  bucket: PredictionBucket;
};
