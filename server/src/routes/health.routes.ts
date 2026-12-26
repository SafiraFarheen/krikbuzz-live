import { Router } from "express";
import type { HealthResponse } from "@krikbuzz/shared";
import { env } from "../config/env.js";
import { checkDatabase } from "../lib/prisma.js";

export const healthRouter = Router();

healthRouter.get("/", async (_req, res) => {
  const dbOk = await checkDatabase();
  const payload: HealthResponse = {
    status: dbOk ? "ok" : "error",
    db: dbOk ? "connected" : "disconnected",
    instanceId: env.INSTANCE_ID,
    uptimeSeconds: Math.floor(process.uptime()),
  };
  res.status(dbOk ? 200 : 503).json(payload);
});
