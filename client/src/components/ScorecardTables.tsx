import type { InningsScore } from "../types.ts";

interface ScorecardTablesProps {
  inningsList: InningsScore[];
}

export function ScorecardTables({ inningsList }: ScorecardTablesProps) {
  if (inningsList.length === 0) {
    return (
      <div className="kb-card kb-muted rounded-xl p-8 text-center text-xs">
        No scorecard data recorded yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {inningsList.map((inn) => (
        <section key={inn.innings} className="kb-card overflow-hidden rounded-xl">
          <div
            className="kb-divider flex items-center justify-between gap-2 border-b px-4 py-3"
            style={{ backgroundColor: "var(--elevated)" }}
          >
            <h3 className="truncate text-xs font-bold uppercase tracking-wider sm:text-sm sm:normal-case sm:tracking-tight">
              Innings {inn.innings} · {inn.battingTeam}
            </h3>
            <span
              className="font-num shrink-0 text-sm font-bold"
              style={{ color: "var(--accent-ink)" }}
            >
              {inn.runs}/{inn.wickets} ({inn.overs})
            </span>
          </div>

          {/* Batting table */}
          <div className="overflow-x-auto slim-scroll">
            <table className="w-full min-w-[340px] text-left text-xs">
              <thead className="kb-muted kb-divider border-b text-[10px] font-semibold uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-2.5">Batter</th>
                  <th className="font-num px-2 py-2.5 text-right">R</th>
                  <th className="font-num px-2 py-2.5 text-right">B</th>
                  <th className="font-num px-2 py-2.5 text-right">4s</th>
                  <th className="font-num px-2 py-2.5 text-right">6s</th>
                  <th className="font-num px-4 py-2.5 text-right">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y kb-divider">
                {inn.batters.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="kb-muted px-4 py-5 text-center">
                      Yet to bat
                    </td>
                  </tr>
                ) : (
                  inn.batters.map((b) => (
                    <tr key={b.name} className="transition-colors hover:bg-[var(--elevated)]/40">
                      <td className="px-4 py-2.5">
                        <div className="font-semibold">
                          {b.name}
                          {!b.out && (
                            <span className="ml-1" style={{ color: "var(--accent-ink)" }}>
                              *
                            </span>
                          )}
                        </div>
                        <div className="kb-muted text-[10px]">
                          {b.out ? b.dismissal : "not out"}
                        </div>
                      </td>
                      <td className="font-num px-2 py-2.5 text-right font-bold">{b.runs}</td>
                      <td className="font-num kb-muted px-2 py-2.5 text-right">{b.balls}</td>
                      <td className="font-num kb-muted px-2 py-2.5 text-right">{b.fours}</td>
                      <td className="font-num kb-muted px-2 py-2.5 text-right">{b.sixes}</td>
                      <td className="font-num kb-secondary px-4 py-2.5 text-right">{b.strikeRate}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div
            className="font-num kb-divider kb-muted flex flex-wrap justify-between gap-2 border-y px-4 py-2 text-[11px]"
            style={{ backgroundColor: "color-mix(in srgb, var(--elevated) 55%, var(--card))" }}
          >
            <span>
              Extras: <strong style={{ color: "var(--text)" }}>{inn.extras}</strong>
            </span>
            <span>
              Run Rate: <strong style={{ color: "var(--text)" }}>{inn.runRate.toFixed(2)}</strong>
            </span>
          </div>

          {/* Bowling table */}
          <div className="overflow-x-auto slim-scroll">
            <table className="w-full min-w-[320px] text-left text-xs">
              <thead className="kb-muted kb-divider border-b text-[10px] font-semibold uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-2.5">Bowler</th>
                  <th className="font-num px-2 py-2.5 text-right">O</th>
                  <th className="font-num px-2 py-2.5 text-right">R</th>
                  <th className="font-num px-2 py-2.5 text-right">W</th>
                  <th className="font-num px-4 py-2.5 text-right">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y kb-divider">
                {inn.bowlers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="kb-muted px-4 py-5 text-center">
                      No overs bowled yet
                    </td>
                  </tr>
                ) : (
                  inn.bowlers.map((bw) => (
                    <tr key={bw.name} className="transition-colors hover:bg-[var(--elevated)]/40">
                      <td className="px-4 py-2.5 font-semibold">{bw.name}</td>
                      <td className="font-num kb-secondary px-2 py-2.5 text-right">{bw.overs}</td>
                      <td className="font-num kb-secondary px-2 py-2.5 text-right">{bw.runs}</td>
                      <td
                        className="font-num px-2 py-2.5 text-right font-bold"
                        style={{ color: bw.wickets > 0 ? "var(--danger)" : "var(--text)" }}
                      >
                        {bw.wickets}
                      </td>
                      <td className="font-num kb-secondary px-4 py-2.5 text-right">{bw.economy}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {inn.fallOfWickets.length > 0 && (
            <div className="kb-divider kb-muted border-t px-4 py-2.5 text-[11px] break-words">
              <span className="font-semibold" style={{ color: "var(--text)" }}>
                Fall of wickets:{" "}
              </span>
              <span className="font-num">
                {inn.fallOfWickets
                  .map((f) => `${f.wicket}-${f.score} (${f.player}, ${f.over})`)
                  .join(", ")}
              </span>
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
