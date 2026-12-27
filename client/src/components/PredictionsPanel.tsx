import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Lock, Target, Trophy } from "lucide-react";
import { PREDICTION_BUCKETS } from "@krikbuzz/shared";
import { api, ApiError } from "../api/client.ts";
import type { ScoredToast } from "../hooks/useMatchRealtime.ts";
import type {
  LeaderboardEntry,
  MatchSnapshotResponse,
  PredictionBucket,
  PredictionDTO,
  PublicUser,
} from "../types.ts";

interface PredictCardProps {
  matchId: string;
  snapshot: MatchSnapshotResponse;
  lastScored: ScoredToast | null;
  user: PublicUser | null;
  onRequireAuth: () => void;
}

const BUCKET_LABELS: Record<PredictionBucket, string> = {
  "0-5": "0 – 5",
  "6-10": "6 – 10",
  "11+": "11+",
};

export function PredictCard({
  matchId,
  snapshot,
  lastScored,
  user,
  onRequireAuth,
}: PredictCardProps) {
  const [myPredictions, setMyPredictions] = useState<PredictionDTO[]>([]);
  const [selectedBucket, setSelectedBucket] = useState<PredictionBucket>("6-10");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const openInnings = snapshot.summary.openPredictionInnings;
  const openOver = snapshot.summary.openPredictionOver;

  const loadMine = useCallback(async () => {
    if (!user) {
      setMyPredictions([]);
      return;
    }
    try {
      const res = await api.getMyPredictions(matchId);
      setMyPredictions(res.predictions);
    } catch {
      // ignore transient errors
    }
  }, [matchId, user]);

  useEffect(() => {
    void loadMine();
  }, [loadMine, snapshot.match.cycle, lastScored]);

  const currentPick =
    openInnings && openOver
      ? myPredictions.find((p) => p.innings === openInnings && p.over === openOver)
      : undefined;

  async function handleSubmit() {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!openInnings || !openOver || currentPick) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.submitPrediction(matchId, openInnings, openOver, selectedBucket);
      setMyPredictions((prev) => [...prev, res.prediction]);
      setFeedback({
        type: "ok",
        text: `Locked ${selectedBucket} runs for Inn ${openInnings}, Over ${openOver}!`,
      });
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof ApiError ? err.message : "Could not submit prediction.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="kb-card overflow-hidden rounded-2xl p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Target className="h-4 w-4 shrink-0" style={{ color: "var(--accent-ink)" }} aria-hidden="true" />
          <h3 className="text-sm font-bold tracking-tight">Predict Next Over</h3>
        </div>
        {openInnings && openOver ? (
          <span
            className="font-num shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
            style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
          >
            I{openInnings} · Over {openOver}
          </span>
        ) : (
          <span className="kb-elevated kb-muted inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold">
            <Lock className="h-3 w-3" aria-hidden="true" />
            Locked
          </span>
        )}
      </div>

      <p className="kb-muted mt-1.5 text-xs">
        {openInnings && openOver
          ? `Runs in next over (Over ${openOver}) · Exact +10, Adjacent +3`
          : "All overs started — reopens next cycle"}
      </p>

      {lastScored && (
        <div className="font-num kb-accent-soft mt-2.5 rounded-xl px-3 py-2 text-[11px]">
          Over {lastScored.over}: <strong>{lastScored.actualRuns} runs</strong> →{" "}
          <strong>{lastScored.winningBucket}</strong>
        </div>
      )}

      <div className="mt-3 grid grid-cols-3 gap-2">
        {PREDICTION_BUCKETS.map((bucket) => {
          const isPicked = currentPick?.bucket === bucket;
          const isSelected = currentPick ? isPicked : selectedBucket === bucket;
          return (
            <button
              key={bucket}
              type="button"
              disabled={submitting || Boolean(currentPick) || !openOver}
              onClick={() => setSelectedBucket(bucket)}
              style={
                isSelected
                  ? {
                      backgroundColor: "var(--accent)",
                      color: "#04231B",
                      borderColor: "var(--accent)",
                    }
                  : undefined
              }
              className={`font-num rounded-xl border py-2.5 text-center text-xs font-bold transition ${
                isSelected
                  ? "shadow-sm"
                  : currentPick
                    ? "kb-elevated kb-muted cursor-not-allowed opacity-50"
                    : "kb-elevated hover:border-[var(--accent)]"
              }`}
            >
              {BUCKET_LABELS[bucket]}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={submitting || Boolean(currentPick) || !openOver}
        onClick={() => void handleSubmit()}
        className="kb-btn-primary mt-3 w-full rounded-xl py-2.5 text-xs font-bold"
      >
        {!user
          ? "Log in to Predict"
          : currentPick
            ? `Locked: ${BUCKET_LABELS[currentPick.bucket]} runs ✓`
            : submitting
              ? "Submitting…"
              : "Submit Prediction"}
      </button>

      {feedback && (
        <div
          role="status"
          className={`mt-2.5 flex items-center gap-2 rounded-xl px-3 py-2 text-xs ${
            feedback.type === "ok" ? "kb-accent-soft" : "kb-danger-soft"
          }`}
        >
          {feedback.type === "ok" ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="min-w-0 break-words">{feedback.text}</span>
        </div>
      )}

      {myPredictions.length > 0 && (
        <div className="kb-divider mt-3 flex flex-wrap gap-1.5 border-t pt-2.5">
          {myPredictions.map((p) => (
            <span
              key={p.id}
              className="font-num kb-elevated rounded-md px-2 py-0.5 text-[10px] font-medium"
            >
              I{p.innings}·O{p.over}: {p.bucket}
              {p.pointsAwarded !== null ? ` (+${p.pointsAwarded})` : ""}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

interface LeaderboardCardProps {
  leaderboard: LeaderboardEntry[];
  user: PublicUser | null;
  onViewAll?: () => void;
  maxRows?: number;
}

export function LeaderboardCard({
  leaderboard,
  user,
  onViewAll,
  maxRows = 5,
}: LeaderboardCardProps) {
  const rows = maxRows ? leaderboard.slice(0, maxRows) : leaderboard;

  function rankStyle(rank: number): React.CSSProperties {
    if (rank === 1) return { backgroundColor: "#F59E0B", color: "#1C1302" };
    if (rank === 2) return { backgroundColor: "#94A3B8", color: "#0F172A" };
    if (rank === 3) return { backgroundColor: "#C2784A", color: "#1C0F06" };
    return { backgroundColor: "var(--elevated)", color: "var(--text-muted)" };
  }

  return (
    <section className="kb-card overflow-hidden rounded-2xl p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h3 className="text-sm font-bold tracking-tight">Leaderboard</h3>
        </div>
        {onViewAll && leaderboard.length > maxRows && (
          <button
            type="button"
            onClick={onViewAll}
            className="text-[11px] font-semibold hover:underline"
            style={{ color: "var(--accent-ink)" }}
          >
            View All →
          </button>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="kb-elevated kb-muted mt-3 rounded-xl p-4 text-center text-xs">
          No scored predictions yet.
        </p>
      ) : (
        <div className="mt-3 space-y-1.5">
          <div className="kb-muted flex justify-between px-2 text-[10px] font-semibold uppercase tracking-wider">
            <span># &nbsp; Fan</span>
            <span>Points</span>
          </div>
          {rows.map((row) => {
            const isMe = user?.id === row.userId;
            return (
              <div
                key={row.userId}
                style={
                  isMe
                    ? {
                        backgroundColor: "var(--accent-soft)",
                        border: "1px solid var(--accent-secondary)",
                      }
                    : undefined
                }
                className="flex items-center justify-between gap-2 rounded-xl px-2 py-2 transition-colors hover:bg-[var(--elevated)]/60"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="font-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold"
                    style={rankStyle(row.rank)}
                  >
                    {row.rank}
                  </span>
                  <span className="truncate text-xs font-semibold">
                    {row.name}
                    {isMe && (
                      <span className="ml-1 text-[10px]" style={{ color: "var(--accent-ink)" }}>
                        (you)
                      </span>
                    )}
                  </span>
                </div>
                <span className="font-num shrink-0 text-xs font-bold">{row.points}</span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** Combined mobile wrapper keeping mobile view clean. */
export function PredictionsPanel(props: PredictCardProps & { leaderboard: LeaderboardEntry[] }) {
  return (
    <div className="space-y-3">
      <PredictCard
        matchId={props.matchId}
        snapshot={props.snapshot}
        lastScored={props.lastScored}
        user={props.user}
        onRequireAuth={props.onRequireAuth}
      />
      <LeaderboardCard leaderboard={props.leaderboard} user={props.user} maxRows={20} />
    </div>
  );
}
