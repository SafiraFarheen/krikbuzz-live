import express from "express";
import cors from "cors";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env.js";
import { openApiSpec } from "./docs/openapi.js";
import { healthRouter } from "./routes/health.routes.js";
import { authRouter } from "./routes/auth.routes.js";
import { matchRouter } from "./routes/match.routes.js";
import { pushRouter } from "./routes/push.routes.js";
import { liveScoresRouter } from "./routes/liveScores.routes.js";

export function createApp() {
  const app = express();

  app.use(
    helmet({
      // Relax CSP only when serving Swagger UI assets at /docs
      contentSecurityPolicy: false,
    })
  );
  app.use(
    cors({
      origin: env.corsOrigins.length === 1 && env.corsOrigins[0] === "*" ? true : env.corsOrigins,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));

  // FastAPI-style interactive API explorer at /docs + raw spec at /openapi.json
  app.get("/openapi.json", (_req, res) => {
    res.json(openApiSpec);
  });
  app.use(
    "/docs",
    swaggerUi.serve,
    swaggerUi.setup(openApiSpec, {
      customSiteTitle: "Krikbuzz Live API Docs",
    })
  );

  // Core API routes
  app.use("/api/health", healthRouter);
  app.use("/api/auth", authRouter);
  app.use("/api/matches", matchRouter);
  app.use("/api/push", pushRouter);
  app.use("/api/live-scores", liveScoresRouter);

  // 404 fallback
  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  // Centralized error handler
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("[http] Unhandled error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  });

  return app;
}
