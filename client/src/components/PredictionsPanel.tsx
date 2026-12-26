import { useCallback, useEffect, useState } from "react";
import { Lock, Trophy, CheckCircle2, AlertCircle } from "lucide-react";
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
      <section className="kb-card overflow-hidden rounded-md p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-bold">Predict Next Over</h3>
            <p className="kb-muted text-[11px]">Exact: +10 pts · Adjacent: +3 pts</p>
          </div>
          {openInnings && openOver ? (
            <span className="kb-brand-soft shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold">
              I{openInnings} · Over {openOver}
            </span>
          ) : (
            <span className="kb-subtle kb-muted inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold">
              <Lock className="h-3 w-3" aria-hidden="true" />
              Closed
            </span>
          )}
        </div>

        {lastScored && (
          <div className="kb-brand-soft mt-3 rounded-lg px-3 py-2 text-xs">
            Over {lastScored.over} (Inn {lastScored.innings}):{" "}
            <strong>{lastScored.actualRuns} runs</strong> · Bucket{" "}
            <strong>{lastScored.winningBucket}</strong>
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
                  className={`rounded-xl border px-2 py-2.5 text-center transition focus:outline-none focus:ring-2 focus:ring-[var(--brand)] ${
                    picked
                      ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand-ink)]"
                      : currentPick
                        ? "kb-subtle kb-muted cursor-not-allowed opacity-60"
                        : "kb-subtle hover:border-[var(--brand)]"
                  }`}
                >
                  <div className="text-sm font-bold tabular-nums">{BUCKET_META[bucket].label}</div>
                  <div className="kb-muted mt-0.5 truncate text-[10px]">
                    {picked ? "Picked ✓" : BUCKET_META[bucket].hint}
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="kb-subtle kb-muted mt-3 rounded-lg p-3 text-center text-xs">
            All overs have started. Predictions reopen next cycle.
          </p>
        )}

        {!user && openInnings && openOver && (
          <p className="kb-muted mt-2.5 text-center text-[11px]">
            <button
              type="button"
              onClick={onRequireAuth}
              className="font-semibold text-[var(--brand-ink)] underline-offset-2 hover:underline"
            >
              Sign in
            </button>{" "}
            to lock your pick.
          </p>
        )}

        {feedback && (
          <div
            role="status"
            className={`mt-3 flex items-center gap-2 rounded-lg px-3 py-2 text-xs ${
              feedback.type === "ok"
                ? "kb-brand-soft"
                : "border border-red-300 bg-red-500/10 text-red-600"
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
            <div className="kb-muted mb-1.5 text-[10px] font-semibold uppercase tracking-wide">
              Your picks
            </div>
            <div className="flex flex-wrap gap-1.5">
              {myPredictions.map((p) => (
                <span
                  key={p.id}
                  className="kb-subtle rounded-full px-2 py-0.5 text-[10px] font-medium tabular-nums"
                >
                  I{p.innings}·O{p.over}: {p.bucket}
                  {p.pointsAwarded !== null ? ` (+${p.pointsAwarded})` : ""}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="kb-card overflow-hidden rounded-md p-4">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" />
          <h3 className="text-sm font-bold">Leaderboard</h3>
        </div>

        {leaderboard.length === 0 ? (
          <p className="kb-subtle kb-muted mt-3 rounded-lg p-4 text-center text-xs">
            No scored predictions yet.
          </p>
        ) : (
          <div className="kb-divider mt-3 overflow-hidden rounded-xl border">
            <table className="w-full text-left text-xs">
              <thead className="kb-subtle kb-muted border-x-0 border-t-0 border-b text-[10px] uppercase tracking-wide">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-2 py-2">Fan</th>
                  <th className="px-2 py-2 text-right">Exact</th>
                  <th className="px-3 py-2 text-right">Pts</th>
                </tr>
              </thead>
              <tbody className="divide-y kb-divider">
                {leaderboard.map((row) => (
                  <tr key={row.userId} className={user?.id === row.userId ? "bg-[var(--brand-soft)]" : ""}>
                    <td className="px-3 py-2 font-bold tabular-nums">{row.rank}</td>
                    <td className="max-w-[130px] truncate px-2 py-2 font-medium">{row.name}</td>
                    <td className="kb-muted px-2 py-2 text-right tabular-nums">
                      {row.exactHits}/{row.predictions}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-[var(--brand-ink)] tabular-nums">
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
