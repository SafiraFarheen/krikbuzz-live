import { Router } from "express";
import { getRealLiveScores } from "../services/cricketApi.service.js";

export const liveScoresRouter = Router();

// GET /api/live-scores — Quota-safe cached real-world matches from CricketData.org
liveScoresRouter.get("/", async (_req, res, next) => {
  try {
    const result = await getRealLiveScores();
    res.json(result);
  } catch (err) {
    next(err);
  }
});
