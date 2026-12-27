import type { BallRecord, MatchSnapshotResponse, RecentBallBadge } from "../types.ts";

interface ScoreboardProps {
  snapshot: MatchSnapshotResponse;
  latestBall?: BallRecord | null;
  isFromCache: boolean;
  cachedAt: string | null;
  replayedCount: number;
}

function ballChipClass(b: RecentBallBadge): string {
  if (b.isWicket) return "bg-red-600 text-white";
  if (b.event === "SIX") return "bg-[#009270] text-white";
  if (b.event === "FOUR") return "bg-blue-600 text-white";
  if (!b.isLegal) return "bg-amber-100 text-amber-800 border border-amber-300";
  if (b.totalRuns === 0) return "kb-subtle kb-muted";
  return "bg-slate-600 text-white";
}

/** Crisp editorial match header & scoreboard — dense, scannable, zero fluff. */
export function Scoreboard({
  snapshot,
  latestBall,
  isFromCache,
  cachedAt,
  replayedCount,
}: ScoreboardProps) {
  const { match, activeInnings, innings, summary } = snapshot;
  const firstInnings = innings.find((i) => i.innings === 1);
  const strikerStat = activeInnings.batters.find((b) => b.name === activeInnings.currentStriker);
  const nonStrikerStat = activeInnings.batters.find(
    (b) => b.name === activeInnings.currentNonStriker
  );
  const bowlerStat = activeInnings.bowlers.find((bw) => bw.name === activeInnings.currentBowler);

  const overEntries = Array.from({ length: match.maxOvers }, (_, idx) => {
    const overNum = idx + 1;
    return {
      overNum,
      runs: activeInnings.overRunsByOver[overNum] ?? null,
    };
  });
  const maxBarRuns = Math.max(12, ...overEntries.map((o) => o.runs ?? 0));

  return (
    <section aria-label="Live scoreboard" className="kb-card w-full min-w-0 overflow-hidden rounded-md">
      {isFromCache && (
        <div className="border-b border-amber-300 bg-amber-50 px-4 py-1.5 text-xs text-amber-900">
          Offline — showing cached scorecard
          {cachedAt ? ` from ${new Date(cachedAt).toLocaleTimeString()}` : ""}.
        </div>
      )}

      {/* Match title line */}
      <div className="kb-divider flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5">
        <div className="min-w-0">
          <h1 className="truncate text-sm font-bold sm:text-base">{match.title}</h1>
          <p className="kb-muted truncate text-[11px]">
            {match.format} · {match.venue}
          </p>
        </div>
        <div className="kb-muted flex shrink-0 items-center gap-2 text-[11px] tabular-nums">
          {replayedCount > 0 && (
            <span className="font-semibold text-[var(--brand-ink)]">
              +{replayedCount} synced
            </span>
          )}
          <span>Ball #{match.lastSeq}</span>
        </div>
      </div>

      {/* Main score block */}
      <div className="px-4 py-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-4">
          <div className="min-w-0" aria-live="polite" aria-atomic="true">
            {match.currentInnings === 2 && firstInnings && (
              <div className="kb-muted mb-1 text-xs font-semibold tabular-nums">
                {firstInnings.battingTeam}: {firstInnings.runs}/{firstInnings.wickets} (
                {firstInnings.overs})
              </div>
            )}
            <div className="flex flex-wrap items-baseline gap-2.5">
              <span className="text-lg font-extrabold tracking-tight sm:text-xl">
                {activeInnings.battingTeam}
              </span>
              <span className="text-2xl font-extrabold tracking-tight tabular-nums sm:text-3xl">
                {summary.runs}/{summary.wickets}
              </span>
              <span className="kb-muted text-sm font-semibold tabular-nums">
                ({summary.overs} ov)
              </span>
              {latestBall && (latestBall.isWicket || latestBall.event === "SIX" || latestBall.event === "FOUR") && (
                <span
                  key={latestBall.seq}
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase text-white ${
                    latestBall.isWicket
                      ? "bg-red-600"
                      : latestBall.event === "SIX"
                        ? "bg-[#009270]"
                        : "bg-blue-600"
                  }`}
                >
                  {latestBall.isWicket ? "Wicket" : latestBall.event === "SIX" ? "Six" : "Four"}
                </span>
              )}
            </div>

            <p className="mt-1.5 text-xs font-semibold text-[#c2410c] dark:text-amber-400">
              {match.resultText
                ? `${match.resultText} — next cycle starts shortly.`
                : summary.requiredRuns !== null && match.status === "live"
                  ? `${activeInnings.battingTeam} need ${summary.requiredRuns} runs in ${summary.ballsRemaining} balls`
                  : match.status === "innings_break"
                    ? `Innings break — target ${match.target}`
                    : `${activeInnings.battingTeam} opted to bat first`}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-4 text-xs tabular-nums">
            <div className="text-right sm:text-left">
              <div className="kb-muted text-[10px] font-semibold uppercase">CRR</div>
              <div className="text-sm font-bold">{summary.runRate.toFixed(2)}</div>
            </div>
            {summary.requiredRunRate !== null ? (
              <div>
                <div className="kb-muted text-[10px] font-semibold uppercase">REQ</div>
                <div className="text-sm font-bold text-[#c2410c] dark:text-amber-400">
                  {summary.requiredRunRate.toFixed(2)}
                </div>
              </div>
            ) : (
              <div>
                <div className="kb-muted text-[10px] font-semibold uppercase">4s / 6s</div>
                <div className="text-sm font-bold">
                  {activeInnings.fours}/{activeInnings.sixes}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Recent balls line */}
        <div className="kb-divider mt-3 flex w-full min-w-0 items-center gap-2 border-t pt-2.5">
          <span className="kb-muted shrink-0 text-[11px] font-semibold">Recent:</span>
          <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto pb-0.5 slim-scroll">
            {activeInnings.recentBalls.length === 0 ? (
              <span className="kb-muted text-xs">—</span>
            ) : (
              activeInnings.recentBalls.map((b) => (
                <span
                  key={b.seq}
                  title={b.label}
                  className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-sm px-1 text-[10px] font-bold tabular-nums ${ballChipClass(
                    b
                  )}`}
                >
                  {b.display}
                </span>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Compact batter/bowler table */}
      {(strikerStat || nonStrikerStat || bowlerStat) && (
        <div className="kb-divider grid w-full min-w-0 border-t sm:grid-cols-2">
          <div className="min-w-0 px-4 py-2.5 text-xs">
            <div className="kb-muted mb-1 flex justify-between text-[10px] font-semibold uppercase">
              <span>Batter</span>
              <span>R (B) · SR</span>
            </div>
            {strikerStat && (
              <div className="flex justify-between gap-2 py-0.5">
                <span className="truncate font-semibold text-[#1d4ed8] dark:text-sky-400">
                  {strikerStat.name}*
                </span>
                <span className="shrink-0 tabular-nums">
                  <strong>{strikerStat.runs}</strong> ({strikerStat.balls}) · {strikerStat.strikeRate}
                </span>
              </div>
            )}
            {nonStrikerStat && nonStrikerStat.name !== strikerStat?.name && (
              <div className="flex justify-between gap-2 py-0.5">
                <span className="truncate text-[#1d4ed8] dark:text-sky-400">
                  {nonStrikerStat.name}
                </span>
                <span className="kb-secondary shrink-0 tabular-nums">
                  <strong>{nonStrikerStat.runs}</strong> ({nonStrikerStat.balls}) ·{" "}
                  {nonStrikerStat.strikeRate}
                </span>
              </div>
            )}
          </div>

          <div className="kb-divider min-w-0 border-t px-4 py-2.5 text-xs sm:border-l sm:border-t-0">
            <div className="kb-muted mb-1 flex justify-between text-[10px] font-semibold uppercase">
              <span>Bowler</span>
              <span>O-R-W · Ec</span>
            </div>
            {bowlerStat ? (
              <div className="flex justify-between gap-2 py-0.5">
                <span className="truncate font-semibold text-[#1d4ed8] dark:text-sky-400">
                  {bowlerStat.name}
                </span>
                <span className="shrink-0 tabular-nums">
                  {bowlerStat.overs}-{bowlerStat.runs}-<strong>{bowlerStat.wickets}</strong> ·{" "}
                  {bowlerStat.economy}
                </span>
              </div>
            ) : (
              <span className="kb-muted">—</span>
            )}

            {/* Inline compact over totals bar */}
            {match.maxOvers <= 10 && (
              <div className="mt-2 flex items-end gap-1" aria-label="Runs per over">
                {overEntries.map((o) => {
                  const pct =
                    o.runs !== null ? Math.max(18, Math.round((o.runs / maxBarRuns) * 100)) : 10;
                  const col =
                    o.runs === null
                      ? "bg-slate-400/25"
                      : o.runs <= 5
                        ? "bg-slate-400"
                        : o.runs <= 10
                          ? "bg-blue-500"
                          : "bg-[#009270]";
                  return (
                    <div
                      key={o.overNum}
                      className="flex min-w-0 flex-1 flex-col items-center gap-0.5"
                      title={o.runs !== null ? `Over ${o.overNum}: ${o.runs} runs` : `Over ${o.overNum}`}
                    >
                      <div className="flex h-4 w-full items-end">
                        <div className={`w-full rounded-[2px] ${col}`} style={{ height: `${pct}%` }} />
                      </div>
                      <span className="kb-muted text-[9px] tabular-nums">
                        O{o.overNum}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
