# Krikbuzz Live — Architecture & Design

This document explains how **Krikbuzz Live** guarantees sub-second live updates, lossless reconnect replay, server-enforced fairness, trustworthy AI outputs, and how it scales to 100,000 concurrent fans.

## 1. High-Level System Architecture

```mermaid
flowchart LR
  subgraph Clients["Fans & Admins (Mobile-First PWA)"]
    UI["React + Vite + SW (Offline Cache)"]
    RAW["Contract Tests / Native WS Clients"]
  end

  subgraph Cluster["Stateless Node.js + Express API Cluster"]
    API1["api-1 (Express + Simulator + Dual WS Hub)"]
    API2["api-2 (Express + Dual WS Hub)"]
  end

  REDIS["Redis Pub/Sub + Cache (Upstash)"]
  PG["PostgreSQL (Supabase, RLS Enabled)"]
  GEMINI["Google Gemini (gemini-3.5-flash-lite)"]
  CRIC["CricketData.org API (Optional)"]

  UI -- "REST + Socket.IO" --> API1
  UI -- "REST + Socket.IO" --> API2
  RAW -- "WS /ws?matchId&since" --> API1
  API1 <--> REDIS
  API2 <--> REDIS
  API1 <--> PG
  API2 <--> PG
  API1 -. "Async (Non-blocking)" .-> GEMINI
  API1 -. "20m Redis Cache" .-> CRIC
```

### Key Architectural Decisions

- **Dual realtime transport sharing one hub (`server/src/realtime/hub.ts`):**
  - Native WebSocket (`ws` with `{ noServer: true }`) mounted strictly on `/ws?matchId=<id>&since=<seq>` to match the required automated contract.
  - Socket.IO mounted on `/socket.io` for the React PWA.
  - HTTP `upgrade` events are routed cleanly by pathname so both coexist on the same port without conflicting.
- **Pure domain layer (`server/src/domain/`):** Cricket math (`cricket.ts`), prediction scoring (`scoring.ts`), and AI guardrails (`guardrails.ts`) have zero DB or network dependencies, making them fast to unit test and reason about.
- **Shared contracts (`packages/shared/`):** Types, roles, prediction buckets (`0-5`, `6-10`, `11+`), scoring points (`10` / `3` / `0`), and rate limit constants (`5 / 10s`) are shared between backend and frontend.

---

## 2. How a Reconnecting Fan Gets Missed Balls (Zero Gaps, Zero Duplicates)

Every ball is assigned a strictly monotonically increasing integer `seq` per match inside a PostgreSQL transaction using row-level locking:

```sql
SELECT id FROM matches WHERE id = $1 FOR UPDATE;
```

Combined with `UNIQUE (match_id, seq)`, concurrent simulator ticks and admin `/simulate` requests can never duplicate or skip a sequence number. Even when the `demo` match finishes and loops to a new `cycle`, **`seq` never resets**.

```mermaid
sequenceDiagram
  participant Fan as Reconnecting Fan
  participant WS as RawWsGateway / SocketIOGateway
  participant DB as PostgreSQL

  Note over Fan: Lost network after ball seq=42
  Fan->>WS: Connect /ws?matchId=demo&since=42
  WS->>WS: State = REPLAYING, pendingLive = []
  WS->>DB: SELECT * FROM balls WHERE match_id='demo' AND seq > 42 ORDER BY seq ASC
  Note over WS: Live ball seq=45 arrives while DB read is in flight
  WS->>WS: Buffer ball 45 into pendingLive (do NOT send yet)
  DB-->>WS: Return missed balls [43, 44]
  WS-->>Fan: { type: "welcome", lastSeq: 45, replayedCount: 2 }
  WS-->>Fan: { type: "ball", seq: 43 }
  WS-->>Fan: { type: "ball", seq: 44 } (lastSentSeq = 44)
  WS->>WS: Drain pendingLive: skip any ball with seq <= lastSentSeq
  WS-->>Fan: { type: "ball", seq: 45 } (lastSentSeq = 45)
  WS->>WS: State = LIVE (direct fan-out from here)
```

---

## 3. How We Stop the AI from Inventing Stats

Both AI features obey strict isolation from the live path and strict grounding:

### A. Non-Blocking Ball Commentary (M6a)
1. Simulator commits ball `seq` to PostgreSQL and **immediately broadcasts** `{ type: "ball", seq, ... }`.
2. In a detached async hook (`bootstrapHooks.ts`), Gemini receives **only** that ball's structured JSON payload (no historical guesses, no totals not present in the input).
3. Once generated (or timed out to a deterministic template), the commentary is saved to Postgres and pushed as a separate `{ type: "commentary", seq, commentary, source }` patch. A slow or failing LLM never delays the live feed.

### B. Anti-Hallucination "Ask the Match" (M6b)
Three defense layers prevent invented statistics:

```mermaid
flowchart TD
  Q["User Question"] --> SCOPE{"isUnanswerableQuestion()"}
  SCOPE -- "weather / toss / pitch / past seasons" --> REFUSE["Immediate Refusal (no LLM call)"]
  SCOPE -- "match stat question" --> FACTS["buildMatchFacts() computed from stored DB balls"]
  FACTS --> LLM["Gemini (temperature: 0, strict JSON-only prompt)"]
  LLM --> VERIFY{"hasUnverifiedNumbers(answer, facts)"}
  VERIFY -- "All numbers exist in MatchFacts" --> OK["Return verified answer (source: gemini)"]
  VERIFY -- "Invented number or LLM error" --> FALLBACK["Reject & return deterministicAnswer(facts)"]
```

- **Zero arithmetic delegated to the LLM:** Runs, wickets, overs (legal balls only), strike rates, economy, top scorer, top wicket-taker, boundary totals, and fall of wickets are all pre-computed in TypeScript (`domain/cricket.ts`).
- **Numeric claim verifier (`domain/guardrails.ts`):** Every numeric token in Gemini's output is cross-checked against the exact set of numbers present in `MatchFacts`. Any fabricated stat is discarded before reaching the user.

---

## 4. Security, Roles & Data Integrity

- **Auth (M1):** Passwords hashed with Node `crypto.scryptSync` and a unique 16-byte random salt; verified via `crypto.timingSafeEqual`. Stateless HS256 JWT Bearer auth.
- **Role enforcement:** Public `POST /api/auth/signup` **always hardcodes `role: "fan"`**, ignoring any caller-supplied role. Admin is seeded strictly from server env vars. `POST /api/matches/:id/simulate` runs `requireAuth` (`401`) then `requireAdmin` (`403` for fans).
- **Predictions (M4):**
  - Locked as soon as **any** delivery (including a wide or no-ball) is stored for `(matchId, cycle, innings, over)`.
  - One prediction per fan per over enforced at the DB level via `UNIQUE (match_id, cycle, user_id, innings, over_num)` (Prisma `P2002` → `HTTP 409`).
- **Fan Chat (M5):** Sliding-window rate limit (`5` messages / `10s` per user+match → `HTTP 429` with `Retry-After`) runs **before** AI moderation (preventing abuse of Gemini quota). Moderation runs a fast deterministic rule filter (including leetspeak normalization) followed by a Gemini harassment classifier (`HTTP 422`).
- **Supabase RLS:** Row-Level Security is enabled on all 7 public tables so no anon REST surface is exposed; only our server's Postgres connection reads/writes.

---

## 5. What Breaks First at 100,000 Concurrent Fans?

| Bottleneck | Why It Breaks First | Mitigation |
| --- | --- | --- |
| **1. Single-process WS memory & fan-out CPU** | 100k open TCP sockets hit OS file descriptor (`ulimit`) limits, RAM growth, and event-loop pauses during per-client JSON serialization. | Run stateless Node pods behind an L4 load balancer + **Redis pub/sub** (already implemented in `hub.ts`), and serialize each room message **once per broadcast** (already implemented). |
| **2. Thundering-herd DB replay storm** | If a mobile tower drops and 20,000 fans reconnect simultaneously with `?since=120`, 20k concurrent `SELECT * FROM balls` queries exhaust Postgres connection pools. | Cache the latest ~200 balls per match in a **Redis Sorted Set (`ZRANGEBYSCORE`)** so reconnect replays serve from memory without hitting Postgres, plus jittered exponential backoff on clients. |
| **3. Process-local chat rate limiter** | `SlidingWindowRateLimiter` uses an in-memory `Map`, so across `N` instances a user could send `5 × N` messages per 10 seconds. | Move the limiter to a **Redis sorted set + atomic Lua script** for cluster-wide enforcement. |
| **4. Hot row lock on chat/scoreboard writes** | Heavy read traffic for `GET /api/matches/:id` compounds with simulator writes. | Push score snapshots into Redis / CDN micro-cache (1s TTL) and add Postgres read replicas for analytics/leaderboard reads. |
| **5. Slow mobile clients** | One stalled client can accumulate megabytes in outbound TCP buffers and OOM the server. | Backpressure guard already terminates sockets with `bufferedAmount > 1 MB` (`rawWs.ts`), forcing clean reconnect replay when signal returns. |
