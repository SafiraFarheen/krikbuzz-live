import type { InningsScore } from "../types.ts";

interface ScorecardTablesProps {
  inningsList: InningsScore[];
}

export function ScorecardTables({ inningsList }: ScorecardTablesProps) {
  if (inningsList.length === 0) {
    return (
      <div className="kb-card kb-muted rounded-xl p-6 text-center text-sm">
        No scorecard data recorded yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {inningsList.map((inn) => (
        <section key={inn.innings} className="kb-card overflow-hidden rounded-md">
          <div className="kb-subtle kb-divider flex items-center justify-between gap-2 border-x-0 border-t-0 border-b px-4 py-2.5">
            <h3 className="truncate text-sm font-bold">
              Innings {inn.innings} · {inn.battingTeam}
            </h3>
            <span className="shrink-0 font-display text-sm font-bold text-[var(--brand-ink)] tabular-nums">
              {inn.runs}/{inn.wickets} ({inn.overs} ov)
            </span>
          </div>

          {/* Batting */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="kb-muted kb-divider border-b text-[10px] uppercase tracking-wide">
                <tr>
                  <th className="px-4 py-2">Batter</th>
                  <th className="px-2 py-2 text-right">R</th>
                  <th className="px-2 py-2 text-right">B</th>
                  <th className="px-2 py-2 text-right">4s</th>
                  <th className="px-2 py-2 text-right">6s</th>
                  <th className="px-4 py-2 text-right">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y kb-divider">
                {inn.batters.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="kb-muted px-4 py-4 text-center">
                      Yet to bat
                    </td>
                  </tr>
                ) : (
                  inn.batters.map((b) => (
                    <tr key={b.name}>
                      <td className="px-4 py-2">
                        <div className="font-semibold">
                          {b.name}
                          {!b.out && <span className="ml-1 text-[var(--brand)]">*</span>}
                        </div>
                        <div className="kb-muted text-[10px]">
                          {b.out ? b.dismissal : "not out"}
                        </div>
                      </td>
                      <td className="px-2 py-2 text-right font-bold tabular-nums">{b.runs}</td>
                      <td className="kb-muted px-2 py-2 text-right tabular-nums">{b.balls}</td>
                      <td className="kb-muted px-2 py-2 text-right tabular-nums">{b.fours}</td>
                      <td className="kb-muted px-2 py-2 text-right tabular-nums">{b.sixes}</td>
                      <td className="kb-secondary px-4 py-2 text-right tabular-nums">{b.strikeRate}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="kb-subtle kb-divider kb-muted flex flex-wrap justify-between gap-2 border-x-0 border-y px-4 py-2 text-[11px] tabular-nums">
            <span>
              Extras: <strong className="text-[var(--fg)]">{inn.extras}</strong>
            </span>
            <span>
              Run Rate: <strong className="text-[var(--fg)]">{inn.runRate.toFixed(2)}</strong>
            </span>
          </div>

          {/* Bowling */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="kb-muted kb-divider border-b text-[10px] uppercase tracking-wide">
                <tr>
                  <th className="px-4 py-2">Bowler</th>
                  <th className="px-2 py-2 text-right">O</th>
                  <th className="px-2 py-2 text-right">R</th>
                  <th className="px-2 py-2 text-right">W</th>
                  <th className="px-4 py-2 text-right">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y kb-divider">
                {inn.bowlers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="kb-muted px-4 py-4 text-center">
                      No overs bowled yet
                    </td>
                  </tr>
                ) : (
                  inn.bowlers.map((bw) => (
                    <tr key={bw.name}>
                      <td className="px-4 py-2 font-semibold">{bw.name}</td>
                      <td className="kb-secondary px-2 py-2 text-right tabular-nums">{bw.overs}</td>
                      <td className="kb-secondary px-2 py-2 text-right tabular-nums">{bw.runs}</td>
                      <td className="px-2 py-2 text-right font-bold text-[var(--brand-ink)] tabular-nums">
                        {bw.wickets}
                      </td>
                      <td className="kb-secondary px-4 py-2 text-right tabular-nums">{bw.economy}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {inn.fallOfWickets.length > 0 && (
            <div className="kb-divider kb-muted border-t px-4 py-2.5 text-[11px] break-words">
              <span className="font-semibold text-[var(--fg)]">Fall of wickets: </span>
              {inn.fallOfWickets
                .map((f) => `${f.wicket}-${f.score} (${f.player}, ${f.over})`)
                .join(", ")}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
