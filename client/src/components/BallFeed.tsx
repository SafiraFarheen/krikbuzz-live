import type { BallRecord } from "../types.ts";

interface BallFeedProps {
  balls: BallRecord[];
  loading: boolean;
}

function getEventChip(ball: BallRecord): { text: string; cls: string } {
  if (ball.isWicket) return { text: "W", cls: "bg-red-600 text-white" };
  if (ball.event === "SIX") return { text: "6", cls: "bg-[#009270] text-white" };
  if (ball.event === "FOUR") return { text: "4", cls: "bg-blue-600 text-white" };
  if (ball.extraType === "wide")
    return { text: `${ball.totalRuns}wd`, cls: "bg-amber-100 text-amber-800 border border-amber-300" };
  if (ball.extraType === "noball")
    return { text: `${ball.totalRuns}nb`, cls: "bg-amber-100 text-amber-800 border border-amber-300" };
  if (ball.extraType === "legbye" || ball.extraType === "bye")
    return { text: `${ball.totalRuns}${ball.extraType === "bye" ? "b" : "lb"}`, cls: "bg-slate-600 text-white" };
  if (ball.runsBat === 0) return { text: "0", cls: "kb-subtle kb-muted" };
  return { text: String(ball.runsBat), cls: "bg-slate-700 text-white" };
}

export function BallFeed({ balls, loading }: BallFeedProps) {
  if (loading && balls.length === 0) {
    return (
      <div className="kb-card divide-y kb-divider rounded-md" aria-busy="true">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-14 animate-pulse px-4 py-3" />
        ))}
      </div>
    );
  }

  if (balls.length === 0) {
    return (
      <div className="kb-card kb-muted rounded-md p-6 text-center text-xs">
        Waiting for the first delivery…
      </div>
    );
  }

  return (
    <div
      className="kb-card divide-y kb-divider overflow-hidden rounded-md"
      aria-label="Ball-by-ball commentary"
    >
      {balls.map((ball) => {
        const chip = getEventChip(ball);
        return (
          <article key={ball.seq} className="flex items-start gap-3 px-4 py-3">
            <div className="flex w-9 shrink-0 flex-col items-center gap-1 pt-0.5">
              <span className="kb-muted text-[11px] font-bold tabular-nums">{ball.label}</span>
              <span
                className={`inline-flex h-5 min-w-5 items-center justify-center rounded-sm px-1 text-[10px] font-bold tabular-nums ${chip.cls}`}
              >
                {chip.text}
              </span>
            </div>

            <div className="min-w-0 flex-1 text-xs leading-relaxed">
              <p className="break-words">
                <span className="font-semibold">
                  {ball.bowler} to {ball.batsman}:
                </span>{" "}
                <span className="kb-secondary">
                  {ball.commentary || "Commentary updating…"}
                </span>
              </p>
            </div>
          </article>
        );
      })}
    </div>
  );
}
