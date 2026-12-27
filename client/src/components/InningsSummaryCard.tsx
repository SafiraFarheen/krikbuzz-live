import type { InningsSummaryDTO } from "../types.ts";

interface InningsSummaryCardProps {
  summaries: InningsSummaryDTO[];
}

export function InningsSummaryCard({ summaries }: InningsSummaryCardProps) {
  if (summaries.length === 0) return null;

  return (
    <div className="space-y-3" aria-label="Innings summaries">
      {summaries.map((sum) => (
        <section key={`${sum.cycle}-${sum.innings}`} className="kb-card overflow-hidden rounded-xl">
          <div
            className="kb-divider flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 text-xs"
            style={{ backgroundColor: "var(--elevated)" }}
          >
            <span
              className="font-bold uppercase tracking-wider"
              style={{ color: "var(--accent-ink)" }}
            >
              Innings {sum.innings} Summary
            </span>
            <span className="font-num font-bold">
              {sum.battingTeam} {sum.scoreSummary}
            </span>
          </div>
          <div className="px-4 py-3.5">
            <h3 className="break-words text-sm font-bold">{sum.headline}</h3>
            <ul className="kb-secondary mt-2 space-y-1.5 text-xs leading-relaxed">
              {sum.highlights.map((h, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: "var(--accent)" }}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 break-words">{h}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ))}
    </div>
  );
}
