import type {
  BallRecord,
  ChatMessageDTO,
  InningsSummaryDTO,
  LeaderboardEntry,
  MatchListItem,
  MatchSnapshotResponse,
  PredictionBucket,
  PredictionDTO,
  PublicUser,
  RealScoresResponse,
} from "../types.ts";

const TOKEN_STORAGE_KEY = "krikbuzz.auth.token";
export const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly data?: Record<string, unknown>
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...(init.body ? { "Content-Type": "application/json" } : {}),
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  });

  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(
      res.status,
      typeof payload.error === "string" ? payload.error : `Request failed (${res.status})`,
      payload
    );
  }
  return payload as T;
}

export const api = {
  signup(email: string, password: string, name: string) {
    return request<{ token: string; user: PublicUser }>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ email, password, name }),
    });
  },

  login(email: string, password: string) {
    return request<{ token: string; user: PublicUser }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },

  me() {
    return request<{ user: PublicUser }>("/api/auth/me");
  },

  listMatches() {
    return request<{ matches: MatchListItem[] }>("/api/matches");
  },

  getMatchSnapshot(matchId: string) {
    return request<MatchSnapshotResponse>(`/api/matches/${encodeURIComponent(matchId)}`);
  },

  getBallsSince(matchId: string, since = 0, limit = 120) {
    return request<{ matchId: string; since: number; lastSeq: number; balls: BallRecord[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}&limit=${limit}`
    );
  },

  submitPrediction(matchId: string, innings: number, over: number, bucket: PredictionBucket) {
    return request<{ prediction: PredictionDTO }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      {
        method: "POST",
        body: JSON.stringify({ innings, over, bucket }),
      }
    );
  },

  getMyPredictions(matchId: string) {
    return request<{ predictions: PredictionDTO[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions/me`
    );
  },

  getLeaderboard(matchId: string) {
    return request<{ matchId: string; leaderboard: LeaderboardEntry[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/leaderboard`
    );
  },

  getChatMessages(matchId: string) {
    return request<{ matchId: string; messages: ChatMessageDTO[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`
    );
  },

  sendChatMessage(matchId: string, text: string) {
    return request<{ message: ChatMessageDTO; remaining: number }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`,
      {
        method: "POST",
        body: JSON.stringify({ text }),
      }
    );
  },

  askMatch(matchId: string, question: string) {
    return request<{
      matchId: string;
      question: string;
      answer: string;
      source: "gemini" | "grounded-engine";
      verified: boolean;
    }>(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: "POST",
      body: JSON.stringify({ question }),
    });
  },

  getSummaries(matchId: string) {
    return request<{ matchId: string; summaries: InningsSummaryDTO[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/summaries`
    );
  },

  simulate(matchId: string, body: { count?: number; event?: string; reset?: boolean }) {
    return request<{ simulatedCount?: number; reset?: boolean }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulate`,
      {
        method: "POST",
        body: JSON.stringify(body),
      }
    );
  },

  getVapidKey() {
    return request<{ enabled: boolean; publicKey: string | null }>("/api/push/vapid-key");
  },

  getRealLiveScores() {
    return request<RealScoresResponse>("/api/live-scores");
  },

  subscribePush(matchId: string, subscription: PushSubscriptionJSON) {
    return request<{ subscribed: boolean; enabled: boolean }>("/api/push/subscribe", {
      method: "POST",
      body: JSON.stringify({ matchId, subscription }),
    });
  },
};
