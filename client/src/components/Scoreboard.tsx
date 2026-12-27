import type { BallRecord, MatchSnapshotResponse } from "../types.ts";
import { DeliveryBadge } from "./DeliveryBadge.tsx";

interface ScoreboardProps {
  snapshot: MatchSnapshotResponse;
  latestBall?: BallRecord | null;
  isFromCache: boolean;
  cachedAt: string | null;
  replayedCount: number;
}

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

  const statusText = match.resultText
    ? `${match.resultText} — next cycle begins shortly`
    : summary.requiredRuns !== null && match.status === "live"
      ? `${activeInnings.battingTeam} need ${summary.requiredRuns} runs in ${summary.ballsRemaining} balls`
      : match.status === "innings_break"
        ? `Innings break · Target ${match.target}`
        : `${activeInnings.battingTeam} batting · Innings ${match.currentInnings}`;

  return (
    <section
      aria-label="Live scoreboard"
      className="kb-card w-full min-w-0 overflow-hidden rounded-xl"
    >
      {isFromCache && (
        <div
          className="border-b px-4 py-1.5 text-xs font-medium"
          style={{
            backgroundColor: "var(--extra-soft)",
            borderColor: "var(--border)",
            color: "var(--extra)",
          }}
        >
          Offline mode — showing cached scorecard
          {cachedAt ? ` (${new Date(cachedAt).toLocaleTimeString()})` : ""}
        </div>
      )}

      {/* Top metadata bar */}
      <div className="kb-divider flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 sm:px-5">
        <div className="min-w-0">
          <h1 className="truncate text-sm font-bold tracking-tight sm:text-[15px]">
            {match.title}
          </h1>
          <p className="kb-muted truncate text-[11px]">
            {match.format} · {match.venue}
          </p>
        </div>
        <div className="font-num kb-muted flex shrink-0 items-center gap-2 text-[11px]">
          {replayedCount > 0 && (
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
              style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent-ink)" }}
            >
              +{replayedCount} synced
            </span>
          )}
          <span>#{match.lastSeq}</span>
        </div>
      </div>

      {/* Main score + telemetry stat tiles */}
      <div className="px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0" aria-live="polite" aria-atomic="true">
            {match.currentInnings === 2 && firstInnings && (
              <div className="font-num kb-muted mb-1 text-xs font-medium">
                {firstInnings.battingTeam}: {firstInnings.runs}/{firstInnings.wickets} (
                {firstInnings.overs})
              </div>
            )}

            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-base font-bold tracking-tight sm:text-lg" style={{ color: "var(--text-secondary)" }}>
                {activeInnings.battingTeam}
              </span>
              <span className="font-num text-3xl font-bold tracking-tight sm:text-4xl">
                {summary.runs}/{summary.wickets}
              </span>
              <span className="font-num kb-muted text-sm font-medium sm:text-base">
                ({summary.overs})
              </span>
              {latestBall && (latestBall.isWicket || latestBall.event === "SIX" || latestBall.event === "FOUR") && (
                <span
                  key={latestBall.seq}
                  className="font-num rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider"
                  style={
                    latestBall.isWicket
                      ? { backgroundColor: "var(--danger-soft)", color: "var(--danger)" }
                      : latestBall.event === "SIX"
                        ? { backgroundColor: "var(--accent)", color: "#06211A" }
                        : { backgroundColor: "var(--boundary-four-soft)", color: "var(--boundary-four)" }
                  }
                >
                  {latestBall.isWicket ? "Wicket" : latestBall.event === "SIX" ? "Six" : "Four"}
                </span>
              )}
            </div>

            <p
              className="mt-1.5 text-xs font-semibold"
              style={{
                color:
                  match.resultText || summary.requiredRuns !== null
                    ? "var(--accent-ink)"
                    : "var(--text-muted)",
              }}
            >
              {statusText}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 shrink-0">
            <div className="kb-elevated min-w-[74px] rounded-lg px-3 py-2 text-right">
              <div className="kb-muted text-[10px] font-semibold uppercase tracking-wider">CRR</div>
              <div className="font-num mt-0.5 text-sm font-bold">{summary.runRate.toFixed(2)}</div>
            </div>

            {summary.requiredRunRate !== null ? (
              <div className="kb-elevated min-w-[74px] rounded-lg px-3 py-2 text-right">
                <div className="kb-muted text-[10px] font-semibold uppercase tracking-wider">RRR</div>
                <div
                  className="font-num mt-0.5 text-sm font-bold"
                  style={{ color: "var(--accent-ink)" }}
                >
                  {summary.requiredRunRate.toFixed(2)}
                </div>
              </div>
            ) : (
              <div className="kb-elevated min-w-[74px] rounded-lg px-3 py-2 text-right">
                <div className="kb-muted text-[10px] font-semibold uppercase tracking-wider">
                  4s / 6s
                </div>
                <div className="font-num mt-0.5 text-sm font-bold">
                  {activeInnings.fours}/{activeInnings.sixes}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Recent deliveries strip */}
        <div className="kb-divider mt-4 flex w-full min-w-0 items-center gap-2.5 border-t pt-3">
          <span className="kb-muted shrink-0 text-[10px] font-bold uppercase tracking-wider">
            Recent
          </span>
          <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5 slim-scroll">
            {activeInnings.recentBalls.length === 0 ? (
              <span className="kb-muted text-xs">No balls bowled yet</span>
            ) : (
              activeInnings.recentBalls.map((b) => (
                <DeliveryBadge
                  key={b.seq}
                  label={b.display}
                  event={b.event}
                  isWicket={b.isWicket}
                  isLegal={b.isLegal}
                  totalRuns={b.totalRuns}
                  title={`Ball ${b.label}`}
                />
              ))
            )}
          </div>
        </div>
      </div>

      {/* Batters & Bowler strip */}
      {(strikerStat || nonStrikerStat || bowlerStat) && (
        <div
          className="kb-divider grid w-full min-w-0 border-t sm:grid-cols-2"
          style={{ backgroundColor: "color-mix(in srgb, var(--elevated) 50%, var(--card))" }}
        >
          <div className="min-w-0 px-4 py-3 text-xs sm:px-5">
            <div className="kb-muted mb-1.5 flex justify-between text-[10px] font-bold uppercase tracking-wider">
              <span>Batting</span>
              <span className="font-num">R (B) · SR</span>
            </div>
            {strikerStat && (
              <div className="flex items-center justify-between gap-2 py-0.5">
                <span className="truncate font-semibold">
                  {strikerStat.name}
                  <span className="ml-1" style={{ color: "var(--accent-ink)" }}>
                    *
                  </span>
                </span>
                <span className="font-num shrink-0">
                  <strong>{strikerStat.runs}</strong>{" "}
                  <span className="kb-muted">({strikerStat.balls}) · {strikerStat.strikeRate}</span>
                </span>
              </div>
            )}
            {nonStrikerStat && nonStrikerStat.name !== strikerStat?.name && (
              <div className="flex items-center justify-between gap-2 py-0.5">
                <span className="kb-secondary truncate">{nonStrikerStat.name}</span>
                <span className="font-num kb-muted shrink-0">
                  {nonStrikerStat.runs} ({nonStrikerStat.balls}) · {nonStrikerStat.strikeRate}
                </span>
              </div>
            )}
          </div>

          <div className="kb-divider min-w-0 border-t px-4 py-3 text-xs sm:border-l sm:border-t-0 sm:px-5">
            <div className="kb-muted mb-1.5 flex justify-between text-[10px] font-bold uppercase tracking-wider">
              <span>Bowling</span>
              <span className="font-num">O-R-W · Ec</span>
            </div>
            {bowlerStat ? (
              <div className="flex items-center justify-between gap-2 py-0.5">
                <span className="truncate font-semibold">{bowlerStat.name}</span>
                <span className="font-num shrink-0">
                  <span className="kb-muted">
                    {bowlerStat.overs}-{bowlerStat.runs}-
                  </span>
                  <strong style={{ color: bowlerStat.wickets > 0 ? "var(--danger)" : "var(--text)" }}>
                    {bowlerStat.wickets}
                  </strong>
                  <span className="kb-muted"> · {bowlerStat.economy}</span>
                </span>
              </div>
            ) : (
              <span className="kb-muted">—</span>
            )}

            {match.maxOvers <= 10 && (
              <div className="mt-2.5 flex items-end gap-1.5" aria-label="Runs per over">
                {overEntries.map((o) => {
                  const pct =
                    o.runs !== null ? Math.max(20, Math.round((o.runs / maxBarRuns) * 100)) : 12;
                  const bg =
                    o.runs === null
                      ? "var(--border)"
                      : o.runs <= 5
                        ? "var(--text-muted)"
                        : o.runs <= 10
                          ? "var(--boundary-four)"
                          : "var(--accent)";
                  return (
                    <div
                      key={o.overNum}
                      className="flex min-w-0 flex-1 flex-col items-center gap-1"
                      title={o.runs !== null ? `Over ${o.overNum}: ${o.runs} runs` : `Over ${o.overNum}`}
                    >
                      <div className="flex h-4 w-full items-end">
                        <div
                          className="w-full rounded-[2px] transition-all duration-300"
                          style={{ height: `${pct}%`, backgroundColor: bg }}
                        />
                      </div>
                      <span className="font-num kb-muted text-[9px]">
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
