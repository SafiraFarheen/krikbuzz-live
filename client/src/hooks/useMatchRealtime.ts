import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { API_BASE, api } from "../api/client.ts";
import type {
  BallRecord,
  ChatMessageDTO,
  ConnectionState,
  InningsScore,
  InningsSummaryDTO,
  LeaderboardEntry,
  MatchRecord,
  MatchSnapshotResponse,
  PredictionBucket,
  ScoreboardSummary,
} from "../types.ts";

const CACHE_PREFIX = "krikbuzz.snapshot.";

interface CachedMatchState {
  snapshot: MatchSnapshotResponse;
  balls: BallRecord[];
  cachedAt: string;
}

function saveOfflineCache(matchId: string, snapshot: MatchSnapshotResponse, balls: BallRecord[]) {
  try {
    const payload: CachedMatchState = {
      snapshot,
      balls: balls.slice(-40),
      cachedAt: new Date().toISOString(),
    };
    localStorage.setItem(`${CACHE_PREFIX}${matchId}`, JSON.stringify(payload));
  } catch {
    // ignore quota errors
  }
}

function loadOfflineCache(matchId: string): CachedMatchState | null {
  try {
    const raw = localStorage.getItem(`${CACHE_PREFIX}${matchId}`);
    return raw ? (JSON.parse(raw) as CachedMatchState) : null;
  } catch {
    return null;
  }
}

export interface ScoredToast {
  innings: number;
  over: number;
  actualRuns: number;
  winningBucket: PredictionBucket;
}

/**
 * Manages REST hydration + Socket.IO real-time updates + automatic reconnect replay (`since=lastSeq`)
 * + offline localStorage scorecard snapshot caching (Bonus PWA).
 */
export function useMatchRealtime(matchId: string) {
  const [snapshot, setSnapshot] = useState<MatchSnapshotResponse | null>(null);
  const [balls, setBalls] = useState<BallRecord[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageDTO[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [summaries, setSummaries] = useState<InningsSummaryDTO[]>([]);
  const [connection, setConnection] = useState<ConnectionState>("connecting");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isFromCache, setIsFromCache] = useState(false);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [instanceId, setInstanceId] = useState<string>("");
  const [lastScored, setLastScored] = useState<ScoredToast | null>(null);
  const [replayedCount, setReplayedCount] = useState(0);

  const lastSeqRef = useRef<number>(0);
  const socketRef = useRef<Socket | null>(null);

  const refreshLeaderboard = useCallback(async () => {
    try {
      const res = await api.getLeaderboard(matchId);
      setLeaderboard(res.leaderboard);
    } catch {
      // keep existing leaderboard
    }
  }, [matchId]);

  const refreshSnapshot = useCallback(async () => {
    try {
      const snap = await api.getMatchSnapshot(matchId);
      setSnapshot(snap);
      lastSeqRef.current = Math.max(lastSeqRef.current, snap.match.lastSeq);
      setIsFromCache(false);
      setCachedAt(null);
      return snap;
    } catch (err) {
      throw err;
    }
  }, [matchId]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setReplayedCount(0);
    lastSeqRef.current = 0;

    async function hydrate() {
      try {
        const [snap, ballsRes, chatRes, lbRes, sumRes] = await Promise.all([
          api.getMatchSnapshot(matchId),
          api.getBallsSince(matchId, Math.max(0, 0), 200),
          api.getChatMessages(matchId),
          api.getLeaderboard(matchId),
          api.getSummaries(matchId),
        ]);

        if (!active) return;

        // Keep balls belonging to the current cycle sorted newest-first in UI, deduplicated
        const cycleBalls = ballsRes.balls.filter((b) => b.cycle === snap.match.cycle);
        const latestSeq = Math.max(
          snap.match.lastSeq,
          ballsRes.balls[ballsRes.balls.length - 1]?.seq ?? 0
        );
        lastSeqRef.current = latestSeq;

        setSnapshot(snap);
        setBalls(cycleBalls.slice().reverse());
        setChatMessages(chatRes.messages);
        setLeaderboard(lbRes.leaderboard);
        setSummaries(sumRes.summaries);
        setIsFromCache(false);
        setCachedAt(null);
        setError(null);
        saveOfflineCache(matchId, snap, cycleBalls.slice().reverse());
      } catch (err) {
        if (!active) return;
        const cached = loadOfflineCache(matchId);
        if (cached) {
          setSnapshot(cached.snapshot);
          setBalls(cached.balls);
          setIsFromCache(true);
          setCachedAt(cached.cachedAt);
          setConnection("offline");
        } else {
          setError(err instanceof Error ? err.message : "Failed to load match data.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void hydrate();

    // Connect Socket.IO (shares same origin via Vite proxy in dev or VITE_API_URL in prod)
    const socket = io(API_BASE || undefined, {
      path: "/socket.io",
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });
    socketRef.current = socket;

    const joinWithSeq = () => {
      socket.emit("match:join", { matchId, since: lastSeqRef.current });
    };

    socket.on("connect", () => {
      if (!active) return;
      setConnection("live");
      joinWithSeq();
    });

    socket.on("disconnect", () => {
      if (!active) return;
      setConnection(navigator.onLine ? "reconnecting" : "offline");
    });

    socket.io.on("reconnect_attempt", () => {
      if (!active) return;
      setConnection("reconnecting");
    });

    socket.on("welcome", (msg: { instanceId: string; replayedCount: number; lastSeq: number }) => {
      if (!active) return;
      setInstanceId(msg.instanceId);
      if (msg.replayedCount > 0) {
        setReplayedCount(msg.replayedCount);
      }
    });

    socket.on(
      "ball",
      (msg: {
        seq: number;
        ball: BallRecord;
        scoreboard: ScoreboardSummary;
        activeInnings: InningsScore;
        matchStatus: MatchRecord["status"];
        currentInnings: number;
        target: number | null;
        resultText: string | null;
      }) => {
        if (!active) return;
        if (msg.seq > lastSeqRef.current) {
          lastSeqRef.current = msg.seq;
        }

        setBalls((prev) => {
          if (prev.some((b) => b.seq === msg.ball.seq)) return prev;
          const next = [msg.ball, ...prev].slice(0, 120);
          return next;
        });

        setSnapshot((prev) => {
          if (!prev) return prev;
          const updatedMatch: MatchRecord = {
            ...prev.match,
            status: msg.matchStatus,
            currentInnings: msg.currentInnings,
            target: msg.target,
            resultText: msg.resultText,
            lastSeq: Math.max(prev.match.lastSeq, msg.seq),
          };
          const updatedInnings = prev.innings.some((i) => i.innings === msg.activeInnings.innings)
            ? prev.innings.map((i) => (i.innings === msg.activeInnings.innings ? msg.activeInnings : i))
            : [...prev.innings, msg.activeInnings];
          const nextSnap: MatchSnapshotResponse = {
            match: updatedMatch,
            innings: updatedInnings,
            activeInnings: msg.activeInnings,
            summary: msg.scoreboard,
          };
          saveOfflineCache(matchId, nextSnap, []);
          return nextSnap;
        });
        setIsFromCache(false);
        setCachedAt(null);
      }
    );

    socket.on(
      "commentary",
      (msg: { seq: number; commentary: string; source: "gemini" | "template" }) => {
        if (!active) return;
        setBalls((prev) =>
          prev.map((b) =>
            b.seq === msg.seq
              ? { ...b, commentary: msg.commentary, commentarySource: msg.source }
              : b
          )
        );
      }
    );

    socket.on("chat", (msg: { message: ChatMessageDTO }) => {
      if (!active) return;
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === msg.message.id)) return prev;
        return [...prev.slice(-79), msg.message];
      });
    });

    socket.on(
      "prediction_scored",
      (msg: {
        innings: number;
        over: number;
        actualRuns: number;
        winningBucket: PredictionBucket;
        leaderboard: LeaderboardEntry[];
      }) => {
        if (!active) return;
        setLeaderboard(msg.leaderboard);
        setLastScored({
          innings: msg.innings,
          over: msg.over,
          actualRuns: msg.actualRuns,
          winningBucket: msg.winningBucket,
        });
      }
    );

    socket.on("innings_summary", (msg: { summary: InningsSummaryDTO }) => {
      if (!active) return;
      setSummaries((prev) => {
        const filtered = prev.filter((s) => s.innings !== msg.summary.innings);
        return [...filtered, msg.summary].sort((a, b) => a.innings - b.innings);
      });
    });

    socket.on("match_reset", (msg: { match: MatchRecord; scoreboard: MatchSnapshotResponse }) => {
      if (!active) return;
      setSnapshot(msg.scoreboard);
      setBalls([]);
      setSummaries([]);
      setLastScored(null);
    });

    const handleOnline = () => {
      if (!active) return;
      setConnection("reconnecting");
      void refreshSnapshot().catch(() => {});
      socket.connect();
    };
    const handleOffline = () => {
      if (!active) return;
      setConnection("offline");
    };
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      active = false;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [matchId, refreshSnapshot]);

  // Persist offline cache cleanly whenever balls/snapshot update
  useEffect(() => {
    if (snapshot && !isFromCache) {
      saveOfflineCache(matchId, snapshot, balls);
    }
  }, [matchId, snapshot, balls, isFromCache]);

  return {
    snapshot,
    balls,
    chatMessages,
    leaderboard,
    summaries,
    connection,
    loading,
    error,
    isFromCache,
    cachedAt,
    instanceId,
    replayedCount,
    lastScored,
    refreshLeaderboard,
    refreshSnapshot,
  };
}
