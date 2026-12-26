export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "Krikbuzz Live API",
    version: "1.0.0",
    description:
      "Real-time cricket match centre API with sequenced ball replay, dual WebSocket (`/ws` & Socket.IO), Redis pub/sub scaling, predictions, moderated chat, grounded Gemini AI, and Web Push.\n\n**Auth:** Click **Authorize** and paste your JWT token from `/api/auth/login` or `/api/auth/signup`.\n\n**Native WebSocket:** `ws://localhost:4000/ws?matchId=demo&since=0`",
  },
  servers: [{ url: "/", description: "Current host" }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },
  paths: {
    "/api/health": {
      get: {
        tags: ["System"],
        summary: "Health & DB connectivity check",
        responses: { "200": { description: "{ status: 'ok', db: 'connected', instanceId, uptimeSeconds }" } },
      },
    },
    "/api/auth/signup": {
      post: {
        tags: ["Auth"],
        summary: "Sign up a fan account (role is always forced to 'fan')",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password", "name"],
                properties: {
                  email: { type: "string", example: "fan@example.com" },
                  password: { type: "string", example: "password123" },
                  name: { type: "string", example: "Aarav" },
                },
              },
            },
          },
        },
        responses: { "201": { description: "{ token, user }" }, "409": { description: "Email already exists" } },
      },
    },
    "/api/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Log in and receive a Bearer JWT",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", example: "admin@krikbuzz.live" },
                  password: { type: "string", example: "your-password" },
                },
              },
            },
          },
        },
        responses: { "200": { description: "{ token, user }" }, "401": { description: "Invalid credentials" } },
      },
    },
    "/api/auth/me": {
      get: {
        tags: ["Auth"],
        summary: "Get the currently authenticated user",
        security: [{ bearerAuth: [] }],
        responses: { "200": { description: "{ user }" }, "401": { description: "Missing or invalid token" } },
      },
    },
    "/api/matches": {
      get: {
        tags: ["Matches"],
        summary: "List all matches with live summary snapshot",
        responses: { "200": { description: "{ matches: [...] }" } },
      },
    },
    "/api/matches/{id}": {
      get: {
        tags: ["Matches"],
        summary: "Full scoreboard snapshot for a match",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", example: "demo" } }],
        responses: { "200": { description: "{ match, scoreboard, innings, activeInnings, summary }" } },
      },
    },
    "/api/matches/{id}/balls": {
      get: {
        tags: ["Matches"],
        summary: "Replay every ball strictly after seq",
        parameters: [
          { name: "id", in: "path", required: true, schema: { type: "string", example: "demo" } },
          { name: "since", in: "query", schema: { type: "integer", default: 0 } },
          { name: "limit", in: "query", schema: { type: "integer", default: 1000 } },
        ],
        responses: { "200": { description: "{ matchId, since, lastSeq, balls: [...] }" } },
      },
    },
    "/api/matches/{id}/predictions": {
      post: {
        tags: ["Predictions"],
        summary: "Submit an over prediction (0-5, 6-10, 11+). Locked once over starts; 1 per fan per over.",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", example: "demo" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["innings", "over", "bucket"],
                properties: {
                  innings: { type: "integer", enum: [1, 2], example: 1 },
                  over: { type: "integer", example: 2 },
                  bucket: { type: "string", enum: ["0-5", "6-10", "11+"], example: "6-10" },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "{ prediction }" },
          "409": { description: "Over already locked or duplicate prediction" },
        },
      },
    },
    "/api/matches/{id}/predictions/me": {
      get: {
        tags: ["Predictions"],
        summary: "List signed-in fan's predictions for current match cycle",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", example: "demo" } }],
        responses: { "200": { description: "{ predictions: [...] }" } },
      },
    },
    "/api/matches/{id}/leaderboard": {
      get: {
        tags: ["Predictions"],
        summary: "Live predictions leaderboard",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", example: "demo" } }],
        responses: { "200": { description: "{ matchId, leaderboard: [...] }" } },
      },
    },
    "/api/matches/{id}/chat": {
      get: {
        tags: ["Chat"],
        summary: "Get latest 50 chat messages for a match",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", example: "demo" } }],
        responses: { "200": { description: "{ matchId, messages: [...] }" } },
      },
      post: {
        tags: ["Chat"],
        summary: "Send a chat message (rate limit: 5/10s -> 429, AI moderation -> 422)",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", example: "demo" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["text"],
                properties: { text: { type: "string", example: "What a cover drive!" } },
              },
            },
          },
        },
        responses: {
          "201": { description: "{ message, remaining }" },
          "422": { description: "Blocked by moderation policy" },
          "429": { description: "Rate limit exceeded (5 msgs per 10 seconds)" },
        },
      },
    },
    "/api/matches/{id}/ask": {
      post: {
        tags: ["AI"],
        summary: "Ask the match (strictly grounded in stored balls; refuses unanswerable questions)",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", example: "demo" } }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["question"],
                properties: { question: { type: "string", example: "Who is the top scorer?" } },
              },
            },
          },
        },
        responses: { "200": { description: "{ matchId, question, answer, source, verified }" } },
      },
    },
    "/api/matches/{id}/summaries": {
      get: {
        tags: ["AI"],
        summary: "G2 AI innings summaries (headline + 3 highlights)",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", example: "demo" } }],
        responses: { "200": { description: "{ matchId, summaries: [...] }" } },
      },
    },
    "/api/matches/{id}/simulate": {
      post: {
        tags: ["Admin"],
        summary: "Simulate 1+ balls or reset a match cycle (admin only)",
        security: [{ bearerAuth: [] }],
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", example: "demo" } }],
        requestBody: {
          required: false,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  count: { type: "integer", minimum: 1, maximum: 30, example: 1 },
                  event: { type: "string", enum: ["DOT", "1", "2", "3", "FOUR", "SIX", "WICKET", "WIDE", "NO_BALL"] },
                  reset: { type: "boolean", example: false },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Simulated balls committed and broadcast" },
          "401": { description: "Authentication required" },
          "403": { description: "Forbidden: admin role required" },
        },
      },
    },
    "/api/live-scores": {
      get: {
        tags: ["Matches"],
        summary: "Cached real-world live & recent cricket matches from CricketData.org",
        responses: { "200": { description: "{ enabled, source, cached, fetchedAt, matches: [...] }" } },
      },
    },
    "/api/push/vapid-key": {
      get: {
        tags: ["Push"],
        summary: "Get VAPID public key for wicket Web Push subscriptions",
        responses: { "200": { description: "{ enabled, publicKey }" } },
      },
    },
    "/api/push/subscribe": {
      post: {
        tags: ["Push"],
        summary: "Save a Web Push subscription for wicket alerts",
        responses: { "201": { description: "{ subscribed: true }" } },
      },
    },
  },
};
