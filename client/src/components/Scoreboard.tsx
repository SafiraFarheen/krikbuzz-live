import { Radio } from "lucide-react";
import type { BallRecord, MatchSnapshotResponse } from "../types.ts";
import { DeliveryBadge } from "./DeliveryBadge.tsx";

interface ScoreboardProps {
  snapshot: MatchSnapshotResponse;
  latestBall?: BallRecord | null;
  isFromCache: boolean;
  cachedAt: string | null;
  replayedCount: number;
  currentOverBalls: BallRecord[];
  theme: "dark" | "light";
}

function TeamEmblem({ team, short }: { team: string; short: string }) {
  if (team === "India") {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full ring-2 ring-white/20 sm:h-11 sm:w-11">
        <svg viewBox="0 0 36 36" className="h-full w-full" aria-hidden="true">
          <rect width="36" height="12" fill="#FF9933" />
          <rect y="12" width="36" height="12" fill="#FFFFFF" />
          <rect y="24" width="36" height="12" fill="#138808" />
          <circle cx="18" cy="18" r="4" fill="none" stroke="#000080" strokeWidth="1.2" />
          <circle cx="18" cy="18" r="1.2" fill="#000080" />
        </svg>
      </span>
    );
  }
  if (team === "Australia") {
    return (
      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full ring-2 ring-white/20 sm:h-11 sm:w-11">
        <svg viewBox="0 0 36 36" className="h-full w-full" aria-hidden="true">
          <rect width="36" height="36" fill="#00247D" />
          <path d="M0 0 L18 18 M18 0 L0 18" stroke="#FFFFFF" strokeWidth="2.5" />
          <path d="M0 0 L18 18 M18 0 L0 18" stroke="#CF142B" strokeWidth="1.2" />
          <path d="M9 0 V18 M0 9 H18" stroke="#FFFFFF" strokeWidth="3.2" />
          <path d="M9 0 V18 M0 9 H18" stroke="#CF142B" strokeWidth="1.6" />
          <circle cx="27" cy="11" r="1.5" fill="#FFFFFF" />
          <circle cx="29" cy="19" r="1.5" fill="#FFFFFF" />
          <circle cx="23" cy="22" r="1.5" fill="#FFFFFF" />
          <circle cx="26" cy="28" r="2" fill="#FFFFFF" />
          <circle cx="10" cy="27" r="2.2" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }
  const bg =
    team.includes("Mumbai")
      ? "#1D4ED8"
      : team.includes("Chennai")
        ? "#EAB308"
        : "#087F65";
  const fg = team.includes("Chennai") ? "#111827" : "#FFFFFF";
  return (
    <span
      className="font-num flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ring-2 ring-white/20 sm:h-11 sm:w-11"
      style={{ backgroundColor: bg, color: fg }}
    >
      {short.slice(0, 3)}
    </span>
  );
}

function getBallLabel(ball: BallRecord): string {
  if (ball.isWicket) return "W";
  if (ball.event === "SIX") return "6";
  if (ball.event === "FOUR") return "4";
  if (ball.extraType === "wide") return `${ball.totalRuns}wd`;
  if (ball.extraType === "noball") return `${ball.totalRuns}nb`;
  if (ball.extraType === "bye") return `${ball.totalRuns}b`;
  if (ball.extraType === "legbye") return `${ball.totalRuns}lb`;
  return String(ball.runsBat);
}

export function Scoreboard({
  snapshot,
  latestBall,
  isFromCache,
  cachedAt,
  replayedCount,
  currentOverBalls,
  theme,
}: ScoreboardProps) {
  const { match, activeInnings, innings, summary } = snapshot;
  const inn1 = innings.find((i) => i.innings === 1);
  const inn2 = innings.find((i) => i.innings === 2);

  const strikerStat = activeInnings.batters.find((b) => b.name === activeInnings.currentStriker);
  const nonStrikerStat = activeInnings.batters.find(
    (b) => b.name === activeInnings.currentNonStriker
  );
  const bowlerStat = activeInnings.bowlers.find((bw) => bw.name === activeInnings.currentBowler);

  const overEntries = Array.from({ length: match.maxOvers }, (_, idx) => {
    const overNum = idx + 1;
    return { overNum, runs: activeInnings.overRunsByOver[overNum] ?? null };
  });
  const maxBarRuns = Math.max(12, ...overEntries.map((o) => o.runs ?? 0));

  const statusText = match.resultText
    ? `${match.resultText} — next demo cycle begins shortly`
    : summary.requiredRuns !== null && match.status === "live"
      ? `${activeInnings.battingTeam} need ${summary.requiredRuns} runs in ${summary.ballsRemaining} balls`
      : match.status === "innings_break"
        ? `Innings break · Target ${match.target}`
        : `${activeInnings.battingTeam} batting first`;

  return (
    <section
      aria-label="Live scoreboard"
      className="kb-card relative w-full min-w-0 overflow-hidden rounded-2xl"
    >
      {/* Atmospheric dark-emerald stadium backdrop (dark mode only for crisp contrast) */}
      {theme === "dark" && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <img
            src="/stadium-hero.jpg"
            alt=""
            className="h-full w-full object-cover object-right opacity-55"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(95deg, rgba(11,17,23,0.96) 0%, rgba(11,17,23,0.88) 52%, rgba(11,17,23,0.58) 100%)",
            }}
          />
        </div>
      )}

      <div className="relative z-10 p-4 sm:p-5">
        {isFromCache && (
          <div
            className="mb-3 rounded-lg px-3 py-1.5 text-xs font-medium"
            style={{ backgroundColor: "var(--extra-soft)", color: "var(--extra)" }}
          >
            Offline mode — cached scorecard
            {cachedAt ? ` (${new Date(cachedAt).toLocaleTimeString()})` : ""}
          </div>
        )}

        {/* Top row: LIVE pill + title */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
              <Radio className="h-3 w-3 live-dot" aria-hidden="true" />
              Live
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-bold tracking-tight sm:text-base">
                {match.title}
              </h1>
              <p className="kb-muted truncate text-[11px]">
                {match.format} · {match.venue}
              </p>
            </div>
          </div>

          <div className="font-num kb-muted flex shrink-0 items-center gap-2 text-[10px]">
            {replayedCount > 0 && (
              <span className="kb-accent-soft rounded px-1.5 py-0.5 font-semibold">
                +{replayedCount} synced
              </span>
            )}
            {latestBall &&
              (latestBall.isWicket || latestBall.event === "SIX" || latestBall.event === "FOUR") && (
                <span
                  key={latestBall.seq}
                  className="rounded px-2 py-0.5 font-bold uppercase"
                  style={
                    latestBall.isWicket
                      ? { backgroundColor: "#EF4444", color: "#FFFFFF" }
                      : latestBall.event === "SIX"
                        ? { backgroundColor: "#00C896", color: "#04231B" }
                        : { backgroundColor: "#2563EB", color: "#FFFFFF" }
                  }
                >
                  {latestBall.isWicket ? "Wicket!" : latestBall.event === "SIX" ? "Six!" : "Four!"}
                </span>
              )}
          </div>
        </div>

        {/* VS Scoreboard Row + CRR/RRR frosted panel */}
        <div
          className="mt-4 flex flex-wrap items-center justify-between gap-4"
          aria-live="polite"
          aria-atomic="true"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-3 sm:gap-5">
            {/* Team A (Innings 1) */}
            <div className="flex items-center gap-2.5">
              <TeamEmblem team={match.teamA} short={match.teamAShort} />
              <div>
                <div className="text-xs font-semibold leading-tight">{match.teamA}</div>
                <div className="kb-muted text-[10px]">1st Innings</div>
              </div>
              <div className="ml-1 flex items-baseline gap-1.5">
                <span className="font-num text-2xl font-extrabold tracking-tight sm:text-[32px]">
                  {inn1 ? `${inn1.runs}/${inn1.wickets}` : "0/0"}
                </span>
                <span className="font-num kb-muted text-xs">({inn1?.overs ?? "0.0"} ov)</span>
              </div>
            </div>

            <span className="kb-muted text-xs font-extrabold uppercase tracking-widest">VS</span>

            {/* Team B (Innings 2) */}
            <div className="flex items-center gap-2.5">
              <TeamEmblem team={match.teamB} short={match.teamBShort} />
              <div>
                <div className="text-xs font-semibold leading-tight">{match.teamB}</div>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-num text-xl font-bold tracking-tight sm:text-2xl">
                    {inn2 ? `${inn2.runs}/${inn2.wickets}` : "Yet to bat"}
                  </span>
                  {inn2 && (
                    <span className="font-num kb-muted text-xs">({inn2.overs} ov)</span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Frosted CRR / RRR tile */}
          <div
            className="kb-elevated flex shrink-0 divide-x kb-divider overflow-hidden rounded-xl backdrop-blur-sm"
            style={{ backgroundColor: "color-mix(in srgb, var(--elevated) 82%, transparent)" }}
          >
            <div className="min-w-[68px] px-3.5 py-2 text-center">
              <div className="kb-muted text-[10px] font-semibold uppercase tracking-wider">CRR</div>
              <div className="font-num mt-0.5 text-sm font-bold">{summary.runRate.toFixed(2)}</div>
            </div>
            <div className="min-w-[68px] px-3.5 py-2 text-center">
              <div className="kb-muted text-[10px] font-semibold uppercase tracking-wider">
                {summary.requiredRunRate !== null ? "RRR" : "4s/6s"}
              </div>
              <div
                className="font-num mt-0.5 text-sm font-bold"
                style={{ color: "var(--accent-ink)" }}
              >
                {summary.requiredRunRate !== null
                  ? summary.requiredRunRate.toFixed(2)
                  : `${activeInnings.fours}/${activeInnings.sixes}`}
              </div>
            </div>
          </div>
        </div>

        {/* Status equation pill */}
        <div className="mt-3">
          <span
            className="inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent-ink)",
              border: "1px solid color-mix(in srgb, var(--accent) 30%, transparent)",
            }}
          >
            {statusText}
          </span>
        </div>

        {/* Recent | This Over split strip */}
        <div className="kb-divider mt-4 grid w-full min-w-0 gap-3 border-t pt-3 sm:grid-cols-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="kb-muted shrink-0 text-[11px] font-semibold">Recent</span>
            <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5 slim-scroll">
              {activeInnings.recentBalls.length === 0 ? (
                <span className="kb-muted text-xs">—</span>
              ) : (
                activeInnings.recentBalls.slice(-8).map((b) => (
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

          <div className="kb-divider flex min-w-0 items-center gap-2 sm:border-l sm:pl-3">
            <span className="kb-muted shrink-0 text-[11px] font-semibold">This Over</span>
            <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5 slim-scroll">
              {currentOverBalls.length === 0 ? (
                <span className="kb-muted text-xs">Starting over</span>
              ) : (
                currentOverBalls.map((b) => (
                  <DeliveryBadge
                    key={b.seq}
                    label={getBallLabel(b)}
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

        {/* Batters & Bowler frosted inner boxes */}
        {(strikerStat || nonStrikerStat || bowlerStat) && (
          <div className="mt-3 grid w-full min-w-0 gap-3 sm:grid-cols-2">
            <div
              className="kb-elevated min-w-0 rounded-xl p-3 text-xs backdrop-blur-sm"
              style={{ backgroundColor: "color-mix(in srgb, var(--elevated) 78%, transparent)" }}
            >
              <div className="kb-muted mb-1.5 flex justify-between text-[10px] font-bold uppercase tracking-wider">
                <span>Batting</span>
                <span className="font-num">R (B) &nbsp; SR</span>
              </div>
              {strikerStat && (
                <div
                  className="mb-1 flex items-center justify-between gap-2 rounded-lg px-2 py-1"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    borderLeft: "2px solid var(--accent)",
                  }}
                >
                  <span className="truncate font-semibold" style={{ color: "var(--accent-ink)" }}>
                    {strikerStat.name} *
                  </span>
                  <span className="font-num shrink-0 font-semibold">
                    {strikerStat.runs} ({strikerStat.balls}) &nbsp; {strikerStat.strikeRate}
                  </span>
                </div>
              )}
              {nonStrikerStat && nonStrikerStat.name !== strikerStat?.name && (
                <div className="flex items-center justify-between gap-2 px-2 py-1">
                  <span className="kb-secondary truncate">{nonStrikerStat.name}</span>
                  <span className="font-num kb-muted shrink-0">
                    {nonStrikerStat.runs} ({nonStrikerStat.balls}) &nbsp; {nonStrikerStat.strikeRate}
                  </span>
                </div>
              )}
            </div>

            <div
              className="kb-elevated min-w-0 rounded-xl p-3 text-xs backdrop-blur-sm"
              style={{ backgroundColor: "color-mix(in srgb, var(--elevated) 78%, transparent)" }}
            >
              <div className="kb-muted mb-1.5 flex justify-between text-[10px] font-bold uppercase tracking-wider">
                <span>Bowling</span>
                <span className="font-num">O - R - W - Ec</span>
              </div>
              {bowlerStat ? (
                <div className="flex items-center justify-between gap-2 py-1">
                  <span className="truncate font-semibold">{bowlerStat.name}</span>
                  <span className="font-num shrink-0">
                    {bowlerStat.overs} - {bowlerStat.runs} -{" "}
                    <strong style={{ color: bowlerStat.wickets > 0 ? "var(--danger)" : "var(--text)" }}>
                      {bowlerStat.wickets}
                    </strong>{" "}
                    - {bowlerStat.economy}
                  </span>
                </div>
              ) : (
                <span className="kb-muted">—</span>
              )}

              {match.maxOvers <= 10 && (
                <div className="mt-2.5 flex items-end gap-1.5" aria-label="Runs per over">
                  {overEntries.map((o) => {
                    const pct =
                      o.runs !== null ? Math.max(25, Math.round((o.runs / maxBarRuns) * 100)) : 20;
                    const bg = o.runs === null ? "var(--border)" : "var(--accent)";
                    return (
                      <div
                        key={o.overNum}
                        className="flex min-w-0 flex-1 flex-col items-center gap-1"
                        title={o.runs !== null ? `Over ${o.overNum}: ${o.runs} runs` : `Over ${o.overNum}`}
                      >
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/20">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{ width: o.runs !== null ? `${pct}%` : "0%", backgroundColor: bg }}
                          />
                        </div>
                        <span className="font-num kb-muted text-[9px]">O{o.overNum}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
