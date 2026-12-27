import { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Lock, Trophy } from "lucide-react";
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

interface PredictionsPanelProps {
  matchId: string;
  snapshot: MatchSnapshotResponse;
  leaderboard: LeaderboardEntry[];
  lastScored: ScoredToast | null;
  user: PublicUser | null;
  onRequireAuth: () => void;
}

const BUCKET_META: Record<PredictionBucket, { label: string; hint: string }> = {
  "0-5": { label: "0–5", hint: "Tight" },
  "6-10": { label: "6–10", hint: "Steady" },
  "11+": { label: "11+", hint: "Big over" },
};

export function PredictionsPanel({
  matchId,
  snapshot,
  leaderboard,
  lastScored,
  user,
  onRequireAuth,
}: PredictionsPanelProps) {
  const [myPredictions, setMyPredictions] = useState<PredictionDTO[]>([]);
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

  async function handlePick(bucket: PredictionBucket) {
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!openInnings || !openOver) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.submitPrediction(matchId, openInnings, openOver, bucket);
      setMyPredictions((prev) => [...prev, res.prediction]);
      setFeedback({
        type: "ok",
        text: `Locked ${bucket} runs for Inn ${openInnings}, Over ${openOver}.`,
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
    <div className="space-y-3">
      <section className="kb-card overflow-hidden rounded-xl p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-xs font-bold uppercase tracking-wider">Over Prediction</h3>
            <p className="kb-muted font-num mt-0.5 text-[11px]">Exact +10 · Adjacent +3</p>
          </div>
          {openInnings && openOver ? (
            <span className="font-num kb-accent-soft shrink-0 rounded-md px-2 py-0.5 text-[10px] font-semibold">
              I{openInnings} · O{openOver}
            </span>
          ) : (
            <span className="kb-elevated kb-muted inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-semibold">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Locked
            </span>
          )}
        </div>

        {lastScored && (
          <div className="font-num kb-accent-soft mt-3 rounded-lg px-3 py-2 text-[11px]">
            I{lastScored.innings}·O{lastScored.over}: <strong>{lastScored.actualRuns} runs</strong>{" "}
            → bucket <strong>{lastScored.winningBucket}</strong>
          </div>
        )}

        {openInnings && openOver ? (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {PREDICTION_BUCKETS.map((bucket) => {
              const picked = currentPick?.bucket === bucket;
              const disabled = submitting || Boolean(currentPick);
              return (
                <button
                  key={bucket}
                  type="button"
                  disabled={disabled}
                  onClick={() => void handlePick(bucket)}
                  style={
                    picked
                      ? {
                          backgroundColor: "var(--accent-soft)",
                          borderColor: "var(--accent)",
                          color: "var(--accent-ink)",
                        }
                      : undefined
                  }
                  className={`rounded-lg border px-2 py-3 text-center transition ${
                    picked
                      ? "border-[var(--accent)]"
                      : currentPick
                        ? "kb-elevated kb-muted cursor-not-allowed opacity-55"
                        : "kb-elevated hover:border-[var(--accent)]"
                  }`}
                >
                  <div className="font-num text-sm font-bold">{BUCKET_META[bucket].label}</div>
                  <div className="kb-muted mt-0.5 truncate text-[10px]">
                    {picked ? "Locked ✓" : BUCKET_META[bucket].hint}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="kb-elevated kb-muted mt-3 rounded-lg p-3 text-center text-xs">
            All overs have started. Predictions reopen next cycle.
          </p>
        )}

        {!user && openInnings && openOver && (
          <p className="kb-muted mt-2.5 text-center text-[11px]">
            <button
              type="button"
              onClick={onRequireAuth}
              className="font-semibold underline-offset-2 hover:underline"
              style={{ color: "var(--accent-ink)" }}
            >
              Log in
            </button>{" "}
            to submit your prediction.
          </p>
        )}

        {feedback && (
          <div
            role="status"
            className={`mt-3 flex items-center gap-2 rounded-lg px-3 py-2 text-xs ${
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
          <div className="kb-divider mt-3 border-t pt-2.5">
            <div className="kb-muted mb-1.5 text-[10px] font-bold uppercase tracking-wider">
              Your picks
            </div>
            <div className="flex flex-wrap gap-1.5">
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
          </div>
        )}
      </section>

      <section className="kb-card overflow-hidden rounded-xl p-4">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4" style={{ color: "var(--accent-ink)" }} aria-hidden="true" />
          <h3 className="text-xs font-bold uppercase tracking-wider">Leaderboard</h3>
        </div>

        {leaderboard.length === 0 ? (
          <p className="kb-elevated kb-muted mt-3 rounded-lg p-4 text-center text-xs">
            No scored predictions yet.
          </p>
        ) : (
          <div className="kb-divider mt-3 overflow-hidden rounded-lg border">
            <table className="w-full text-left text-xs">
              <thead
                className="kb-muted kb-divider border-b text-[10px] font-semibold uppercase tracking-wider"
                style={{ backgroundColor: "var(--elevated)" }}
              >
                <tr>
                  <th className="font-num px-3 py-2">#</th>
                  <th className="px-2 py-2">Fan</th>
                  <th className="font-num px-2 py-2 text-right">Exact</th>
                  <th className="font-num px-3 py-2 text-right">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y kb-divider">
                {leaderboard.map((row) => (
                  <tr
                    key={row.userId}
                    style={
                      user?.id === row.userId
                        ? { backgroundColor: "var(--accent-soft)" }
                        : undefined
                    }
                  >
                    <td className="font-num kb-muted px-3 py-2 font-semibold">{row.rank}</td>
                    <td className="max-w-[130px] truncate px-2 py-2 font-semibold">{row.name}</td>
                    <td className="font-num kb-muted px-2 py-2 text-right">
                      {row.exactHits}/{row.predictions}
                    </td>
                    <td
                      className="font-num px-3 py-2 text-right font-bold"
                      style={{ color: "var(--accent-ink)" }}
                    >
                      {row.points}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
