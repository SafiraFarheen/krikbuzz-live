import type { InningsSummaryDTO } from "../types.ts";

interface InningsSummaryCardProps {
  summaries: InningsSummaryDTO[];
}

export function InningsSummaryCard({ summaries }: InningsSummaryCardProps) {
  if (summaries.length === 0) return null;

  return (
    <div className="space-y-2.5" aria-label="Innings summaries">
      {summaries.map((sum) => (
        <section
          key={`${sum.cycle}-${sum.innings}`}
          className="kb-card overflow-hidden rounded-md"
        >
          <div className="kb-subtle kb-divider flex flex-wrap items-center justify-between gap-2 border-x-0 border-t-0 border-b px-4 py-2 text-xs">
            <span className="font-bold uppercase tracking-wide text-[var(--brand-ink)]">
              Innings {sum.innings} Summary
            </span>
            <span className="font-bold tabular-nums">
              {sum.battingTeam} {sum.scoreSummary}
            </span>
          </div>
          <div className="px-4 py-3">
            <h3 className="break-words text-sm font-bold">{sum.headline}</h3>
            <ul className="kb-secondary mt-2 list-disc space-y-1 pl-4 text-xs">
              {sum.highlights.map((h, i) => (
                <li key={i} className="break-words">
                  {h}
                </li>
              ))}
            </ul>
          </div>
        </section>
      ))}
    </div>
  );
}
