# Krikbuzz Live

A real-time cricket match centre with sub-second WebSocket fan-out, gap-free reconnect replay, over-by-over predictions, AI-moderated fan chat, and strictly grounded Gemini AI commentary & Q&A.

Built as a TypeScript monorepo (`packages/shared`, `server`, `client`).

## Highlights & Verified Benchmarks

- **50 concurrent native `/ws` clients** (`tests/integration/realtime.smoke.ts`): `0` missed balls, **331 ms** end-to-end max latency (HTTP POST → row-locked Postgres commit → fan-out), exact reconnect replay `[2, 3, 4]`.
- **2-instance horizontal scaling via Redis pub/sub (G1)** (`tests/integration/redis-scale.smoke.ts`): ball simulated on `api-1` delivered over Upstash Redis pub/sub to a fan connected only to `api-2` in **438 ms**.
- **Unit tests (`npm test`)**: **18/18 passing** (cricket rules, wides/no-balls/byes/run-outs, prediction locking & scoring, `scrypt`/JWT/RBAC, sliding-window rate limiter, AI moderation & hallucination guardrails).
- **Live Gemini AI (`gemini-3.5-flash-lite`)**: non-blocking 1-line ball commentary, subtle harassment moderation (`HTTP 422`), DB-grounded Q&A with numeric verification + out-of-scope refusal, and 3-highlight innings summaries (G2).
- **Bonus features**:
  - Web Push wicket notifications (VAPID)
  - Offline-capable PWA (`manifest.json`, Service Worker `sw.js`, cached scorecard snapshot)
  - Voice "Ask the match" (Web Speech API)
- **Extra**: Real-world live & recent cricket scores via **CricketData.org** (`GET /api/live-scores`), cached for 20 minutes in Redis to protect free-tier quota.

## Monorepo Structure

```text
.
├── packages/shared/       # Shared TS types, roles, prediction buckets, constants
├── server/                # Express 5 + Prisma + Socket.IO + native /ws + Gemini + Redis
│   ├── prisma/            # PostgreSQL schema & idempotent seed (demo + admin)
│   ├── src/
│   │   ├── config/        # Zod-validated environment configuration
│   │   ├── domain/        # Pure cricket math, scoring & AI guardrails (zero DB/IO)
│   │   ├── middleware/    # JWT auth, server-side RBAC, sliding-window rate limiter
│   │   ├── realtime/      # Unified hub, Socket.IO gateway & native /ws gateway
│   │   ├── routes/        # health, auth, matches, push, live-scores
│   │   ├── services/      # auth, match, prediction, chat, ai, simulator, push, cricketApi
│   │   └── docs/          # OpenAPI 3.0 spec served at /docs (Swagger UI)
│   └── tests/             # Unit & live integration smoke tests
├── client/                # React 19 + Vite + TypeScript + Tailwind v4 PWA
├── Dockerfile             # Production server image
├── docker-compose.yml     # Local Redis + 2 API instances (G1 demo)
├── render.yaml            # Render backend blueprint
├── client/vercel.json     # Vercel SPA + SW config
└── ARCHITECTURE.md        # Sequence diagrams, replay protocol, AI guardrails & 100k scale plan
```

## Required API Contract

Interactive Swagger UI is served at **`/docs`** (OpenAPI JSON at `/openapi.json`).

| Method & Path | Auth | Behavior |
| --- | --- | --- |
| `GET /api/health` | Public | `{ status: "ok", db: "connected", instanceId, uptimeSeconds }` |
| `POST /api/auth/signup` | Public | `{ email, password, name }` → `201 { token, user }` (role always forced to `fan`) |
| `POST /api/auth/login` | Public | `{ email, password }` → `200 { token, user }` |
| `GET /api/auth/me` | Bearer | Current authenticated user |
| `GET /api/matches` | Public | Lists all matches with live scoreboard summary |
| `GET /api/matches/:id` | Public | Full scoreboard snapshot for match |
| `GET /api/matches/:id/balls?since=<seq>` | Public | `{ balls: [...] }` strictly every ball with `seq > since` ascending |
| `WS /ws?matchId=<id>&since=<seq>` | Public | Replay-before-live JSON messages (`type: "ball"`, increasing integer `seq`) |
| `POST /api/matches/:id/predictions` | Bearer | `{ innings, over, bucket }` (`0-5`, `6-10`, `11+`); `409` if locked or duplicate |
| `GET /api/matches/:id/predictions/me` | Bearer | Signed-in fan's picks for the active match cycle |
| `GET /api/matches/:id/leaderboard` | Public | Live ranked prediction leaderboard (`10` exact / `3` adjacent / `0` miss) |
| `GET /api/matches/:id/chat` | Public | Latest 50 chat messages |
| `POST /api/matches/:id/chat` | Bearer | `{ text }`; rate-limited `5/10s` (`429`), AI-moderated (`422`), broadcast live |
| `POST /api/matches/:id/ask` | Public | `{ question }` → `{ answer, source, verified }` (DB-grounded + refusals) |
| `GET /api/matches/:id/summaries` | Public | G2 AI innings summaries (headline + 3 highlights) |
| `POST /api/matches/:id/simulate` | **Admin** | `401` unauth / `403` fan / `201` admin; optional `{ count, event, reset }` |
| `GET /api/live-scores` | Public | Real-world matches from CricketData.org (20-min Redis cache) |
| `GET /api/push/vapid-key` | Public | `{ enabled, publicKey }` for Web Push |
| `POST /api/push/subscribe` | Optional | Stores Web Push subscription for wicket alerts |

## Local Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```
2. **Configure environment**
   Copy `server/.env.example` to `server/.env` and set `DATABASE_URL`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (and optionally `REDIS_URL`, `GEMINI_API_KEY`, `CRICKET_API_KEY`, `VAPID_*`).
3. **Push Prisma schema & seed**
   ```bash
   npm run build --workspace=packages/shared
   npm run db:generate
   npm run db:push
   npm run db:seed
   ```
4. **Start backend & frontend**
   ```bash
   # Terminal 1 (API + simulator + WS + Swagger at http://localhost:4000/docs)
   npm run dev:server

   # Terminal 2 (React PWA at http://localhost:5173)
   npm run dev:client
   ```

## Running Tests

```bash
# Pure unit tests (cricket math, scoring, auth/RBAC, rate limit, AI guardrails)
npm test

# Live integration smoke tests (require server/.env pointing to Postgres/Redis)
cd server
node --import tsx tests/integration/auth.smoke.ts
node --import tsx tests/integration/realtime.smoke.ts     # 50 concurrent WS clients + replay
node --import tsx tests/integration/redis-scale.smoke.ts  # 2-instance Redis pub/sub (G1)
node --import tsx tests/integration/features.smoke.ts     # Predictions, chat 422/429, AI, G2
```

## Multi-Instance Demo (G1)

```bash
docker compose up --build
```
Starts `redis`, `api-1` (`:4000`), and `api-2` (`:4001`, simulator disabled so only `api-1` writes balls). Any ball committed on `api-1` fans out over Redis pub/sub to fans connected to `api-2`.

## Deployment

- **Backend (Render / Railway):** Use `render.yaml` (or `server/Dockerfile`), set env vars from `server/.env.example`, and set `CORS_ORIGIN` to your deployed frontend URL. Health check path: `/api/health`.
- **Frontend (Vercel):** Set Root Directory to `client`, configure `VITE_API_URL=https://your-backend-url` (`client/vercel.json` handles SPA rewrites and Service Worker headers).
- **Database & Cache:** Managed PostgreSQL (Supabase/Neon) + Upstash Redis.

See [ARCHITECTURE.md](./ARCHITECTURE.md) for sequence diagrams, reconnect replay design, AI grounding guardrails, and the 100,000-fan scaling analysis.
