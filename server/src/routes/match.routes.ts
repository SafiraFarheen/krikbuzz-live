import { Router } from "express";
import { z } from "zod";
import { PREDICTION_BUCKETS } from "@krikbuzz/shared";
import { buildMatchFacts } from "../domain/cricket.js";
import { prisma } from "../lib/prisma.js";
import { requireAdmin, requireAuth, type AuthenticatedRequest } from "../middleware/auth.js";
import { chatRateLimiter } from "../middleware/rateLimit.js";
import { realtimeHub } from "../realtime/hub.js";
import { askMatchQuestion, moderateChatMessage } from "../services/ai.service.js";
import { getRecentChatMessages, saveChatMessage } from "../services/chat.service.js";
import {
  getBallsSince,
  getMatchById,
  getMatchSnapshot,
  listMatchesWithSummary,
} from "../services/match.service.js";
import {
  getLeaderboard,
  getUserPredictions,
  PredictionError,
  submitPrediction,
} from "../services/prediction.service.js";
import { matchSimulator, type ForcedEvent } from "../services/simulator.service.js";

export const matchRouter = Router();

const simulateSchema = z.object({
  count: z.coerce.number().int().min(1).max(30).optional().default(1),
  event: z
    .enum(["DOT", "1", "2", "3", "FOUR", "SIX", "WICKET", "WIDE", "NO_BALL"])
    .optional(),
  reset: z.boolean().optional().default(false),
});

const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1),
  bucket: z.enum(PREDICTION_BUCKETS),
});

const chatSchema = z.object({
  text: z.string().trim().min(1, "Message cannot be empty").max(400, "Message too long (max 400 chars)"),
});

const askSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, "Question is too short")
    .max(300, "Question too long (max 300 chars)"),
});

// GET /api/matches
matchRouter.get("/", async (_req, res, next) => {
  try {
    const matches = await listMatchesWithSummary();
    res.json({ matches });
  } catch (err) {
    next(err);
  }
});

// GET /api/matches/:id
matchRouter.get("/:id", async (req, res, next) => {
  try {
    const data = await getMatchSnapshot(req.params.id);
    if (!data) {
      res.status(404).json({ error: `Match "${req.params.id}" not found.` });
      return;
    }
    res.json({
      match: data.match,
      scoreboard: data.scoreboard,
      innings: data.scoreboard.innings,
      activeInnings: data.scoreboard.activeInnings,
      summary: data.scoreboard.summary,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/matches/:id/balls?since=<seq>&limit=<n>
matchRouter.get("/:id/balls", async (req, res, next) => {
  try {
    const match = await getMatchById(req.params.id);
    if (!match) {
      res.status(404).json({ error: `Match "${req.params.id}" not found.` });
      return;
    }

    const sinceRaw = req.query.since;
    const sinceParsed = typeof sinceRaw === "string" && sinceRaw !== "" ? Number(sinceRaw) : 0;
    const since = Number.isFinite(sinceParsed) && sinceParsed >= 0 ? Math.floor(sinceParsed) : 0;

    const limitRaw = req.query.limit;
    const limitParsed = typeof limitRaw === "string" && limitRaw !== "" ? Number(limitRaw) : 1000;
    const limit = Number.isFinite(limitParsed)
      ? Math.min(2000, Math.max(1, Math.floor(limitParsed)))
      : 1000;

    const balls = await getBallsSince(match.id, since, limit);
    res.json({
      matchId: match.id,
      since,
      lastSeq: match.lastSeq,
      balls,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/matches/:id/predictions — Auth required, locked when over starts, 1 per fan per over
matchRouter.post("/:id/predictions", requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const parsed = predictionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid prediction payload. Expected { innings, over, bucket: '0-5'|'6-10'|'11+' }.",
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const prediction = await submitPrediction({
      matchId: String(req.params.id),
      userId: req.user!.id,
      innings: parsed.data.innings,
      over: parsed.data.over,
      bucket: parsed.data.bucket,
    });

    res.status(201).json({ prediction });
  } catch (err) {
    if (err instanceof PredictionError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    next(err);
  }
});

// GET /api/matches/:id/predictions/me — Current cycle predictions for signed-in fan
matchRouter.get("/:id/predictions/me", requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const match = await getMatchById(String(req.params.id));
    if (!match) {
      res.status(404).json({ error: `Match "${req.params.id}" not found.` });
      return;
    }
    const predictions = await getUserPredictions(match.id, match.cycle, req.user!.id);
    res.json({ predictions });
  } catch (err) {
    next(err);
  }
});

// GET /api/matches/:id/leaderboard
matchRouter.get("/:id/leaderboard", async (req, res, next) => {
  try {
    const match = await getMatchById(String(req.params.id));
    if (!match) {
      res.status(404).json({ error: `Match "${req.params.id}" not found.` });
      return;
    }
    const leaderboard = await getLeaderboard(match.id);
    res.json({ matchId: match.id, leaderboard });
  } catch (err) {
    next(err);
  }
});

// GET /api/matches/:id/chat
matchRouter.get("/:id/chat", async (req, res, next) => {
  try {
    const match = await getMatchById(String(req.params.id));
    if (!match) {
      res.status(404).json({ error: `Match "${req.params.id}" not found.` });
      return;
    }
    const messages = await getRecentChatMessages(match.id, 50);
    res.json({ matchId: match.id, messages });
  } catch (err) {
    next(err);
  }
});

// POST /api/matches/:id/chat — Auth required, rate limit (5 / 10s -> 429), AI moderation (422)
matchRouter.post("/:id/chat", requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const matchId = String(req.params.id);
    const match = await getMatchById(matchId);
    if (!match) {
      res.status(404).json({ error: `Match "${matchId}" not found.` });
      return;
    }

    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid chat message",
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    // 1. Sliding-window rate limit check (5 msgs / 10s per user+match)
    const rateCheck = chatRateLimiter.check(`${matchId}:${req.user!.id}`);
    if (!rateCheck.allowed) {
      const retrySeconds = Math.ceil(rateCheck.retryAfterMs / 1000);
      res.setHeader("Retry-After", String(retrySeconds));
      res.status(429).json({
        error: `Slow down! Rate limit exceeded (5 messages per 10 seconds). Try again in ${retrySeconds}s.`,
        retryAfterMs: rateCheck.retryAfterMs,
      });
      return;
    }

    // 2. Abuse moderation (deterministic rules + Gemini classifier) -> HTTP 422
    const moderation = await moderateChatMessage(parsed.data.text);
    if (!moderation.allowed) {
      res.status(422).json({
        error: moderation.reason || "Message blocked by moderation policy.",
        moderated: true,
        source: moderation.source,
      });
      return;
    }

    // 3. Persist & broadcast in real time
    const message = await saveChatMessage(matchId, req.user!, parsed.data.text);
    realtimeHub.publish(matchId, {
      type: "chat",
      matchId,
      message,
    });

    res.status(201).json({ message, remaining: rateCheck.remaining });
  } catch (err) {
    next(err);
  }
});

// POST /api/matches/:id/ask — Grounded AI Q&A with anti-hallucination verification
matchRouter.post("/:id/ask", async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    const parsed = askSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid question",
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const data = await getMatchSnapshot(matchId);
    if (!data) {
      res.status(404).json({ error: `Match "${matchId}" not found.` });
      return;
    }

    const summaryRows = await prisma.inningsSummary.findMany({
      where: { matchId, cycle: data.match.cycle },
      orderBy: { innings: "asc" },
    });

    const facts = buildMatchFacts(
      data.scoreboard,
      data.balls,
      summaryRows.map((s) => ({
        innings: s.innings,
        headline: s.headline,
        highlights: s.highlights as string[],
      }))
    );

    const result = await askMatchQuestion(parsed.data.question, facts);
    res.json({
      matchId,
      question: parsed.data.question,
      answer: result.answer,
      source: result.source,
      verified: result.verified,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/matches/:id/summaries — G2 AI 3-highlight innings summaries
matchRouter.get("/:id/summaries", async (req, res, next) => {
  try {
    const match = await getMatchById(String(req.params.id));
    if (!match) {
      res.status(404).json({ error: `Match "${req.params.id}" not found.` });
      return;
    }

    const rows = await prisma.inningsSummary.findMany({
      where: { matchId: match.id, cycle: match.cycle },
      orderBy: { innings: "asc" },
    });

    res.json({
      matchId: match.id,
      summaries: rows.map((s) => ({
        id: s.id.toString(),
        matchId: s.matchId,
        cycle: s.cycle,
        innings: s.innings,
        battingTeam: s.battingTeam,
        scoreSummary: s.scoreSummary,
        headline: s.headline,
        highlights: s.highlights as string[],
        source: s.source,
        createdAt: s.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/matches/:id/simulate — Admin ONLY
matchRouter.post("/:id/simulate", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const matchId = String(req.params.id);
    const match = await getMatchById(matchId);
    if (!match) {
      res.status(404).json({ error: `Match "${matchId}" not found.` });
      return;
    }

    const parsed = simulateSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: "Invalid simulate payload",
        details: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    if (parsed.data.reset) {
      const resetResult = await matchSimulator.resetMatchCycle(matchId);
      res.status(200).json({ reset: true, ...resetResult });
      return;
    }

    const simulatedBalls = [];
    let latestState = null;

    for (let i = 0; i < parsed.data.count; i++) {
      latestState = await matchSimulator.simulateSingleBall(
        matchId,
        parsed.data.event as ForcedEvent | undefined
      );
      simulatedBalls.push(latestState.ball);
      if (latestState.match.status === "completed") break;
    }

    res.status(201).json({
      simulatedCount: simulatedBalls.length,
      balls: simulatedBalls,
      match: latestState?.match ?? match,
      summary: latestState?.scoreboard.summary ?? null,
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes("completed")) {
      res.status(409).json({ error: err.message });
      return;
    }
    next(err);
  }
});
